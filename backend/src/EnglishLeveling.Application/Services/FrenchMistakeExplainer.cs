using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

/// <summary>Explique, en anglais, les erreurs de qui apprend le français.</summary>
public sealed class FrenchMistakeExplainer(IGameDataRepository data)
{
    private const int MaxPeers = 3;

    public ExplanationDto Explain(Question q, IReadOnlyList<string>? given) => q.Type switch
    {
        QuizModes.Irregular => new(given is null ? null : KeyFormsMistake(q.Verb, given), KeyFormsRules(q.Verb)),
        QuizModes.Conjugation => new(given is null ? null : ConjugationMistake(q, given[0]), ConjugationRules(q)),
        QuizModes.Dictation => new(given is null ? null : DictationMistake(q, given[0]), DictationRules(q)),
        QuizModes.Tense or QuizModes.Proof => new(null, [$"{q.Tense!.Name}: {q.Tense.Formula}.", q.Tense.Usage, q.Tense.Tip]),
        QuizModes.Pairs => new(null, q.Group.Select((v, i) => (Verb: v, Given: given?[i])).Where(x => x.Given != x.Verb.Meanings[0])
            .Select(x => $"{x.Verb.Base} = {x.Verb.Meanings[0]}").ToList()),
        QuizModes.Truth => new($"“{q.Verb.Base}” means “{q.Verb.Meanings[0]}”.", []),
        QuizModes.Order => new("Usual order: subject, verb, object, then place and time. Most adjectives come after the noun.", []),
        QuizModes.Letters => new(null, []),
        QuizModes.EnFr or QuizModes.Listen => new(given is null ? null : MeaningMistake(q.Verb, given[0]), []),
        _ => new(given is null ? null : WordMistake(q, given[0]), [])
    };

    // ---------- Présent avec « je » et participe passé ----------

    private string? KeyFormsMistake(Verb verb, IReadOnlyList<string> given)
    {
        var parts = new List<string>();
        foreach (var (answer, accepted, name) in new[] { (given[0], PresentForms(verb), "present with “je”"), (given[1], verb.Participle, "past participle") })
        {
            if (AnswerChecker.CheckFrenchForm(answer, accepted).Correct) parts.Add($"Your {name}, “{answer.Trim()}”, is right.");
            else if (OwnForm(verb, answer) is { } own) parts.Add($"“{answer.Trim()}” is {own}, not the {name}.");
            else if (accepted.Any(a => IsTypo(a, answer))) parts.Add($"Almost: the {name} is spelled “{accepted[0]}”.");
        }
        return parts.Count == 0 ? null : string.Join(' ', parts);
    }

    private static List<string> PresentForms(Verb verb) => [.. verb.Past, .. verb.Variant?.Present.Take(1) ?? []];

    private List<string> KeyFormsRules(Verb verb)
    {
        var ending = Ending(verb.Participle[0]);
        var peers = data.Verbs.Where(v => v != verb && v.Irregular && Ending(v.Participle[0]) == ending).Take(MaxPeers)
            .Select(v => $"{v.Base} → {v.Participle[0]}").ToList();
        List<string> rules =
        [
            $"Present: {Row(verb, "present")}.",
            $"Past participle ({verb.Participle[0]}): used after {(verb.Etre ? "être" : "avoir")} → {Conjugator.Conjugate(verb, "passe-compose", "elle", VerbForms.Affirmative)[0]}."
        ];
        if (peers.Count > 0) rules.Add($"Participles in -{ending}: {string.Join(", ", peers)}.");
        return rules;
    }

    private static string Ending(string participle) => participle[^1] switch
    {
        's' => "is", 't' => "t", 'u' or 'û' => "u", 'i' => "i", _ => participle[^1].ToString()
    };

    // ---------- Conjugaison ----------

    private string? ConjugationMistake(Question q, string raw)
    {
        var (verb, tense, subject, form) = (q.Verb, q.Tense!, q.Subject!, q.Form!);
        var typed = AnswerChecker.FoldFrench(raw);
        var key = Key(raw, subject);
        var (shown, expected) = (raw.Trim(), q.Accepted[0][0]);

        bool Matches(Verb v, string tenseId, string who, string how) => Conjugator.Supports(tenseId, how) &&
            Conjugator.Conjugate(v, tenseId, who, how).Any(s => Key(s, who) == key);

        var words = typed.Split(' ').SkipWhile(w => w is "que" or "qu" or "est" or "ce").ToList();
        var first = words.FirstOrDefault() == "j" ? "je" : words.FirstOrDefault();
        // « vous » après « nous » est peut-être le pronom réfléchi : seul le premier mot désigne le sujet.
        if (first != subject && Conjugator.Subjects.Contains(first)) return $"You used “{first}”, but the subject here is “{subject}”.";

        if (FrenchConjugator.WithoutElision(verb, tense.Id, subject, form).Any(s => AnswerChecker.FoldFrench(s) == typed) ||
            (typed.StartsWith("je ") && subject == "je" && q.Accepted[0].Any(s => Key(s, subject) == key)))
            return $"Before a vowel or a silent h, je, ne, me, te, se, de and que lose their e: “{expected}”.";

        if (form == VerbForms.Interrogative && Matches(verb, tense.Id, subject, VerbForms.Affirmative))
            return "That is a statement. In conversation a rising voice is enough, but here ask a real question: est-ce que… or the inversion.";
        if (form == VerbForms.Negative && q.Accepted[0].Any(s => Without(Without(Key(s, subject), "ne"), "n") == key))
            return "You left out “ne”. It often disappears in speech, but written French needs both parts: ne… pas.";
        if (form == VerbForms.Negative && q.Accepted[0].Any(s => Without(Key(s, subject), "pas") == key))
            return "You left out “pas”: a negation has two parts, ne… pas.";

        foreach (var other in new[] { VerbForms.Affirmative, VerbForms.Negative, VerbForms.Interrogative }.Where(f => f != form))
            if (Matches(verb, tense.Id, subject, other))
                return $"The tense is right, but you wrote {FormName(other)}: this asks for {FormName(form)}.";

        if (verb.Etre && FrenchConjugator.IsCompound(tense.Id) && q.Accepted[0].Any(s => OtherAgreements(Key(s, subject), verb.Participle).Contains(key)))
            return "With être, the past participle agrees with the subject: add -e for a woman, -s for several people, -es for several women.";

        if (Conjugator.Subjects.Any(s => s != subject && Matches(verb, tense.Id, s, form)))
            return $"The tense is right, but the ending does not match “{subject}”: it should be “{expected}”.";

        if (data.Tenses.FirstOrDefault(t => t != tense && Matches(verb, t.Id, subject, form)) is { } otherTense)
            return $"“{shown}” is the {otherTense.Name} ({otherTense.LocalName}), not the {tense.Name}.";

        if (verb.Pronominal && Matches(verb with { Pronominal = false, Base = FrenchConjugator.Infinitive(verb) }, tense.Id, subject, form))
            return $"The reflexive pronoun is missing: {verb.Base} keeps me, te, se, nous or vous in front of the verb.";

        if (FrenchConjugator.IsCompound(tense.Id) && CompoundMistake(verb, v => Matches(v, tense.Id, subject, form)) is { } compound) return compound;
        if (Matches(verb with { Forms = Flat(FrenchConjugator.Infinitive(verb)), Variant = null }, tense.Id, subject, form))
            return $"“{FrenchConjugator.Infinitive(verb)}” is the infinitive: the verb has to change with its subject, “{expected}”.";

        return q.Accepted[0].Any(s => IsTypo(Key(s, subject), key)) ? $"Almost: check the spelling of “{expected}”." : null;
    }

    private static string? CompoundMistake(Verb verb, Func<Verb, bool> matches)
    {
        var participle = verb.Participle[0];
        if (!verb.Pronominal && matches(verb with { Etre = !verb.Etre }))
            return verb.Etre
                ? $"{Capital(verb.Base)} is one of the few verbs that use être, not avoir, in compound tenses."
                : $"{Capital(verb.Base)} uses avoir, not être, in compound tenses.";
        if (matches(verb with { Participle = [FrenchConjugator.Infinitive(verb)] }))
            return $"“{FrenchConjugator.Infinitive(verb)}” is the infinitive. After the auxiliary, use the past participle: {participle}.";
        if (verb.Forms!.Present.Concat(verb.Gerund).Any(f => matches(verb with { Participle = [f] })))
            return $"After the auxiliary, use the past participle: {participle}.";
        return null;
    }

    /// <summary>La même phrase avec tous les accords du participe : allé, allée, allés, allées.</summary>
    private static IEnumerable<string> OtherAgreements(string sentence, List<string> participles) =>
        participles.SelectMany(p => new[] { "", "e", "s", "es" }.Select(end => sentence[..(sentence.LastIndexOf(' ') + 1)] + AnswerChecker.FoldFrench(p + end)));

    private List<string> ConjugationRules(Question q)
    {
        var (verb, tense, subject, form) = (q.Verb, q.Tense!, q.Subject!, q.Form!);
        List<string> rules = [$"{tense.Name}: {char.ToLowerInvariant(tense.Usage[0])}{tense.Usage[1..]}", $"Pattern: {tense.Formula}.", $"{Row(verb, tense.Id)}."];
        var example = Conjugator.Display(q.Accepted[0][0], form);
        if (form == VerbForms.Negative) rules.Add($"Negation: ne and pas go around the conjugated word → {example}");
        if (form == VerbForms.Interrogative) rules.Add($"Question: est-ce que + the statement → {example} The inversion is fine too: {Conjugator.Display(q.Accepted[0][^1], form)}");
        if (verb.Etre && FrenchConjugator.IsCompound(tense.Id) && subject is ("je" or "tu" or "nous" or "vous"))
            rules.Add($"Both the masculine and the feminine are accepted with “{subject}”.");
        return rules;
    }

    /// <summary>« je mange, tu manges, il mange, nous mangeons, vous mangez, ils mangent ».</summary>
    private static string Row(Verb verb, string tenseId) => string.Join(", ",
        new[] { "je", "tu", "il", "nous", "vous", "ils" }.Select(s => Conjugator.Conjugate(verb, tenseId, s, VerbForms.Affirmative)[0]));

    private static VerbTables Flat(string word)
    {
        var row = Enumerable.Repeat(word, 6).ToList();
        return new VerbTables(row, row, row, row, row, row);
    }

    private static string FormName(string form) => form switch
    {
        VerbForms.Negative => "a negation",
        VerbForms.Interrogative => "a question",
        _ => "a statement"
    };

    /// <summary>La phrase sans « que » ni sujet, sans accents secondaires, pour comparer « j'ai mangé » et « ai mangé ».</summary>
    private static string Key(string sentence, string subject)
    {
        var words = AnswerChecker.FoldFrench(sentence).Split(' ').ToList();
        if (words[0] is "que" or "qu") words.RemoveAt(0);
        if (words.Count > 1 && (words[0] == subject || (subject == "je" && words[0] == "j"))) words.RemoveAt(0);
        return string.Join(' ', words);
    }

    private static string Without(string sentence, string word)
    {
        var words = sentence.Split(' ').ToList();
        words.Remove(word);
        return string.Join(' ', words);
    }

    // ---------- Sens, mot et dictée ----------

    private string? MeaningMistake(Verb verb, string raw)
    {
        var accepted = verb.Meanings.Select(AnswerChecker.MeaningKey).ToHashSet();
        var wrong = AnswerChecker.SplitAlternatives(raw).FirstOrDefault(p => !accepted.Contains(AnswerChecker.MeaningKey(p)));
        if (wrong is null) return null;
        var key = AnswerChecker.MeaningKey(wrong);
        var owners = data.Verbs.Where(v => v.Meanings.Any(m => AnswerChecker.MeaningKey(m) == key)).Take(MaxPeers).Select(v => v.Base).ToList();
        return owners.Count > 0 ? $"“{wrong}” is rather {string.Join(" or ", owners)}." : $"“{wrong}” is not one of the meanings of {verb.Base}.";
    }

    private string? WordMistake(Question q, string raw)
    {
        var given = raw.Trim();
        var key = AnswerChecker.FoldFrench(raw);
        if (data.Verbs.FirstOrDefault(v => v != q.Verb && AnswerChecker.FoldFrench(v.Base) == key) is { } other)
            return $"“{given}” means {string.Join(", ", other.Meanings)}.";
        if (OwnForm(q.Verb, raw) is { } own) return $"That is the right verb, but “{given}” is {own}. The infinitive is {q.Verb.Base}.";
        if (OtherVerb(q.Verb, raw) is { } form) return form;
        var close = q.Accepted[0].FirstOrDefault(a => IsTypo(a, raw));
        return close is null ? null : $"Almost: it is spelled “{close}”.";
    }

    private string? DictationMistake(Question q, string raw)
    {
        var heard = q.Accepted[0][0];
        if (OwnForm(q.Verb, raw) is { } own)
            return $"That is the right verb, but “{raw.Trim()}” is {own}. Many endings sound the same: the subject tells you to write “{heard}”.";
        if (OtherVerb(q.Verb, raw) is { } other) return other;
        return IsTypo(heard, raw) ? $"Almost: it is spelled “{heard}”." : null;
    }

    private static List<string> DictationRules(Question q) =>
        [$"Full sentence: {q.Verb.Example}", $"“{q.Accepted[0][0]}” is {OwnForm(q.Verb, q.Accepted[0][0]) ?? "a form"} of {q.Verb.Base}."];

    private static string? OwnForm(Verb v, string raw)
    {
        var given = AnswerChecker.FoldFrench(raw);
        bool Is(string form) => AnswerChecker.FoldFrench(form) == given;
        if (Is(v.Base) || Is(FrenchConjugator.Infinitive(v))) return "the infinitive";
        if (v.Participle.Any(Is)) return "the past participle";
        if (v.Gerund.Any(Is)) return "the -ant form";
        foreach (var (row, name) in new[]
                 {
                     (v.Forms!.Present, "present"), (v.Forms.Imperfect, "imperfect"), (v.Forms.Future, "future"), (v.Forms.Conditional, "conditional"),
                     (v.Forms.Subjunctive, "subjunctive"), (v.Forms.PastHistoric, "past historic")
                 })
            if (row.FindIndex(Is) is var i and >= 0) return $"the {name} with “{People[i]}”";
        return null;
    }

    private static readonly string[] People = ["je", "tu", "il", "nous", "vous", "ils"];

    private string? OtherVerb(Verb verb, string raw) => data.Verbs
        .Where(v => v != verb).Select(v => (Verb: v, Form: OwnForm(v, raw))).FirstOrDefault(x => x.Form is not null) is { Form: { } form } found
        ? $"“{raw.Trim()}” is {form} of another verb: {found.Verb.Base} ({found.Verb.Meanings[0]})."
        : null;

    private static string Capital(string text) => char.ToUpperInvariant(text[0]) + text[1..];

    private static bool IsTypo(string expected, string given)
    {
        var (a, b) = (AnswerChecker.FoldFrench(expected), AnswerChecker.FoldFrench(given));
        return a.Length >= 4 && AnswerChecker.Distance(a, b) == 1;
    }
}
