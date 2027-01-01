using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

public sealed record CheckResult(bool Correct, string? Note = null);

/// <summary>Compare une réponse tapée aux réponses acceptées, sans pénaliser la ponctuation, les accents ou les contractions.</summary>
public static partial class AnswerChecker
{
    private static readonly HashSet<string> NoApostrophe =
        ["dont", "doesnt", "didnt", "wont", "isnt", "arent", "wasnt", "werent", "hasnt", "havent", "hadnt", "wouldnt"];

    /// <summary>Le sens d'un verbe, dans la langue du joueur.</summary>
    public static CheckResult CheckMeaning(string given, IReadOnlyList<string> accepted, IEnumerable<string> allKnown) =>
        Learning.IsFrench ? CheckEnglishMeaning(given, accepted, allKnown) : CheckFrench(given, accepted, allKnown);

    /// <summary>Un verbe écrit dans la langue apprise.</summary>
    /// <param name="others">Les autres verbes du jeu : « battre » ne vaut pas « se battre ».</param>
    public static CheckResult CheckWord(string given, IReadOnlyList<string> accepted, IEnumerable<string> others) =>
        Learning.IsFrench ? CheckFrenchVerb(given, accepted, others) : CheckEnglish(given, accepted);

    /// <summary>Une forme conjuguée isolée (prétérit, participe, mot d'une dictée).</summary>
    public static CheckResult CheckForm(string given, IReadOnlyList<string> accepted) =>
        Learning.IsFrench ? CheckFrenchForm(given, accepted) : CheckEnglish(given, accepted);

    /// <summary>Deux traductions de même clé veulent dire la même chose.</summary>
    internal static string MeaningKey(string text) => Learning.IsFrench ? NormalizeEnglish(Precision().Replace(text, "")) : NormalizeFrench(text);

    private static CheckResult CheckEnglishMeaning(string given, IReadOnlyList<string> accepted, IEnumerable<string> allKnown)
    {
        var parts = SplitAlternatives(given);
        if (parts.Count == 0) return new CheckResult(false);
        string? note = null;
        foreach (var key in parts.Select(MeaningKey))
        {
            if (accepted.Any(a => MeaningKey(a) == key)) continue;
            var close = key.Length >= 6 ? accepted.FirstOrDefault(a => Distance(MeaningKey(a), key) == 1) : null;
            if (close is null || allKnown.Any(k => MeaningKey(k) == key)) return new CheckResult(false);
            note = $"Small typo: {close}";
        }
        return new CheckResult(true, note);
    }

    private static CheckResult CheckFrenchVerb(string given, IReadOnlyList<string> accepted, IEnumerable<string> others)
    {
        var direct = CheckFrenchForm(given, accepted);
        if (direct.Correct) return direct;
        var key = FoldFrench(given);
        var full = accepted.FirstOrDefault(a => ReflexivePronoun().IsMatch(a) && FoldFrench(ReflexivePronoun().Replace(a, "")) == key);
        return full is null || others.Any(o => FoldFrench(o) == key) ? new CheckResult(false) : new CheckResult(true, $"The full verb is “{full}”.");
    }

    /// <summary>
    /// Français : un accent oublié est pardonné et signalé, sauf le « é » final, qui change le temps (mange / mangé).
    /// « je » ou le pronom réfléchi devant la forme sont acceptés.
    /// </summary>
    public static CheckResult CheckFrenchForm(string given, IReadOnlyList<string> accepted)
    {
        var bare = LeadingPronoun().Replace(Flatten(given), "");
        foreach (var typed in new[] { Flatten(given), bare })
            if (Match(typed, accepted) is { } found) return found;
        return new CheckResult(false);
    }

    private static CheckResult CheckFrenchConjugation(string given, IReadOnlyList<string> accepted, string subject, string form)
    {
        // Le groupe verbal seul suffit, et « que » n'est pas exigé au subjonctif. Exception : « nous levons » n'est pas « nous nous levons ».
        var targets = form == VerbForms.Interrogative ? accepted : accepted
            .Concat(accepted.Select(s => s.StartsWith("que ") ? s[4..] : s.StartsWith("qu'") ? s[3..] : s))
            .Concat(accepted.Select(s => FrenchConjugator.WithoutSubject(s, subject)).Where(s => !s.StartsWith(subject + " "))).ToList();
        return Match(Flatten(given), targets) ?? new CheckResult(false);
    }

    private static CheckResult? Match(string typed, IReadOnlyList<string> accepted)
    {
        if (accepted.Any(a => Flatten(a) == typed)) return new CheckResult(true);
        var key = FoldFrench(typed);
        return accepted.FirstOrDefault(a => FoldFrench(a) == key) is { } exact ? new CheckResult(true, $"Mind the accents: {exact}") : null;
    }

    /// <summary>Minuscules, sans ponctuation : « Est-ce qu'il mange ? » donne « est ce qu il mange ».</summary>
    private static string Flatten(string text) => Spaces().Replace(Clean(text).Replace('\'', ' ').Replace('-', ' ').Replace("œ", "oe"), " ").Trim();

    internal static string FoldFrench(string text) =>
        string.Join(' ', Flatten(text).Split(' ').Select(w => FinalE().Match(w) is { Success: true } end ? NoAccents(w[..end.Index]) + "é" + end.Groups[1] : NoAccents(w)));

    private static string NoAccents(string text) =>
        string.Concat(text.Normalize(NormalizationForm.FormD).Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark));

    /// <summary>Traduction anglaise : l'orthographe doit être exacte, « to » est facultatif.</summary>
    public static CheckResult CheckEnglish(string given, IEnumerable<string> accepted)
    {
        var targets = accepted.Select(NormalizeEnglish).ToHashSet();
        var parts = SplitAlternatives(given).Select(NormalizeEnglish).ToList();
        return new CheckResult(parts.Count > 0 && parts.All(targets.Contains));
    }

    /// <summary>Traduction française : tolère les accents oubliés et une faute de frappe, sauf si elle donne un autre verbe connu.</summary>
    public static CheckResult CheckFrench(string given, IReadOnlyList<string> accepted, IEnumerable<string> allKnown)
    {
        var parts = SplitAlternatives(given);
        if (parts.Count == 0) return new CheckResult(false);
        string? note = null;
        foreach (var part in parts)
        {
            var key = NormalizeFrench(part);
            var exact = accepted.FirstOrDefault(a => NormalizeFrench(a) == key);
            if (exact is not null)
            {
                if (!string.Equals(KeepAccents(exact), KeepAccents(part), StringComparison.Ordinal)) note = $"Orthographe exacte : {exact}";
                continue;
            }
            var close = key.Length >= 6 ? accepted.FirstOrDefault(a => Distance(NormalizeFrench(a), key) == 1) : null;
            if (close is null || allKnown.Any(k => NormalizeFrench(k) == key)) return new CheckResult(false);
            note = $"Petite faute de frappe : {close}";
        }
        return new CheckResult(true, note);
    }

    /// <summary>Conjugaison : phrase entière, ou groupe verbal seul (sauf à l'interrogatif, où l'ordre des mots compte).</summary>
    public static CheckResult CheckConjugation(string given, IReadOnlyList<string> accepted, string subject, string form)
    {
        if (Learning.IsFrench) return CheckFrenchConjugation(given, accepted, subject, form);
        var targets = new HashSet<string>();
        foreach (var sentence in accepted.Select(Clean))
        {
            targets.Add(sentence);
            if (form != VerbForms.Interrogative) targets.Add(sentence[(subject.Length + 1)..]);
        }
        return new CheckResult(ExpandContractions(Clean(given)).Any(targets.Contains));
    }

    public static bool SharesTranslation(Verb a, Verb b) =>
        a.Meanings.Select(MeaningKey).Intersect(b.Meanings.Select(MeaningKey)).Any();

    internal static List<string> SplitAlternatives(string text) =>
        text.Split([',', '/', ';'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).ToList();

    internal static string Clean(string text) =>
        Spaces().Replace(Punctuation().Replace(text.ToLowerInvariant().Replace('’', '\'').Replace('‘', '\''), " "), " ").Trim();

    internal static string NormalizeEnglish(string text)
    {
        var clean = Clean(text);
        return clean.StartsWith("to ") ? clean[3..] : clean;
    }

    private static string KeepAccents(string text) => ReflexivePronoun().Replace(Clean(text).Replace("œ", "oe"), "");

    internal static string NormalizeFrench(string text) => NoAccents(KeepAccents(text));

    internal static IEnumerable<string> ExpandContractions(string text)
    {
        var words = text.Split(' ').Select(w => NoApostrophe.Contains(w) ? w[..^1] + "'t" : w);
        var expanded = string.Join(' ', words)
            .Replace("won't", "will not").Replace("n't", " not")
            .Replace("'m", " am").Replace("'re", " are").Replace("'ve", " have").Replace("'ll", " will");
        // 's = is ou has ; 'd = had ou would.
        foreach (var s in new[] { " is", " has" })
            foreach (var d in new[] { " had", " would" })
                yield return expanded.Replace("'s", s).Replace("'d", d);
    }

    /// <summary>Distance de Damerau-Levenshtein (une inversion de deux lettres compte pour une faute).</summary>
    internal static int Distance(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (var i = 0; i <= a.Length; i++) d[i, 0] = i;
        for (var j = 0; j <= b.Length; j++) d[0, j] = j;
        for (var i = 1; i <= a.Length; i++)
            for (var j = 1; j <= b.Length; j++)
            {
                var cost = a[i - 1] == b[j - 1] ? 0 : 1;
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) d[i, j] = Math.Min(d[i, j], d[i - 2, j - 2] + 1);
            }
        return d[a.Length, b.Length];
    }

    [GeneratedRegex(@"[.?!,;:""()\u2026]")] private static partial Regex Punctuation();
    [GeneratedRegex(@"\s+")] private static partial Regex Spaces();
    /// <summary>Précision entre parenthèses : « to know (a person) ».</summary>
    [GeneratedRegex(@"\s*\([^)]*\)")] private static partial Regex Precision();
    [GeneratedRegex(@"^(je |j )?(me |m |se |s )?")] private static partial Regex LeadingPronoun();
    [GeneratedRegex(@"[éèê](e?s?)$")] private static partial Regex FinalE();
    [GeneratedRegex(@"^(se |s')")] private static partial Regex ReflexivePronoun();
}
