using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

public sealed record CheckResult(bool Correct, string? Note = null);

/// <summary>Compare une réponse tapée aux réponses acceptées, sans pénaliser la ponctuation, les accents ou les contractions.</summary>
public static partial class AnswerChecker
{
    private static readonly HashSet<string> NoApostrophe =
        ["dont", "doesnt", "didnt", "wont", "isnt", "arent", "wasnt", "werent", "hasnt", "havent", "hadnt", "wouldnt"];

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
    public static CheckResult CheckConjugation(string given, IEnumerable<string> accepted, string subject, string form)
    {
        var targets = new HashSet<string>();
        foreach (var sentence in accepted.Select(Clean))
        {
            targets.Add(sentence);
            if (form != VerbForms.Interrogative) targets.Add(sentence[(subject.Length + 1)..]);
        }
        return new CheckResult(ExpandContractions(Clean(given)).Any(targets.Contains));
    }

    public static bool SharesTranslation(Verb a, Verb b) =>
        a.French.Select(NormalizeFrench).Intersect(b.French.Select(NormalizeFrench)).Any();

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

    internal static string NormalizeFrench(string text)
    {
        var decomposed = KeepAccents(text).Normalize(NormalizationForm.FormD);
        return string.Concat(decomposed.Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark));
    }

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
    [GeneratedRegex(@"^(se |s')")] private static partial Regex ReflexivePronoun();
}
