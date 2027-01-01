using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

/// <summary>
/// Explique une mauvaise réponse : d'abord ce qui cloche dans ce qui a été écrit, puis la règle à retenir.
/// Ici, les règles de l'anglais ; celles du français sont dans <see cref="FrenchMistakeExplainer"/>.
/// </summary>
public sealed class MistakeExplainer(IGameDataRepository data)
{
    private const int MaxPeers = 3;

    public ExplanationDto Explain(Question q, IReadOnlyList<string> answers)
    {
        // Temps écoulé ou champ vide : rien à analyser, on rappelle seulement la règle.
        var given = answers.Count == q.Accepted.Count && answers.All(a => !string.IsNullOrWhiteSpace(a)) ? answers : null;
        if (Learning.IsFrench) return new FrenchMistakeExplainer(data).Explain(q, given);
        return q.Type switch
        {
            QuizModes.Irregular => new(given is null ? null : ThreeFormsMistake(q.Verb, given), ThreeFormsRules(q.Verb)),
            QuizModes.Conjugation => new(given is null ? null : ConjugationMistake(q, given[0]), ConjugationRules(q)),
            QuizModes.Dictation => new(given is null ? null : DictationMistake(q, given[0]), DictationRules(q)),
            QuizModes.Tense or QuizModes.Proof => new(null, [$"{q.Tense!.Name} : {q.Tense.Formula}.", q.Tense.Usage, q.Tense.Tip]),
            QuizModes.Pairs => new(null, q.Group.Select((v, i) => (Verb: v, Given: given?[i])).Where(x => x.Given != x.Verb.Meanings[0])
                .Select(x => $"to {x.Verb.Base} = {x.Verb.Meanings[0]}").ToList()),
            QuizModes.Truth => new($"to {q.Verb.Base} veut dire « {q.Verb.Meanings[0]} ».", []),
            QuizModes.Order => new("Ordre habituel : sujet, verbe, complément, puis le lieu et le moment.", []),
            QuizModes.Letters => new(null, []),
            QuizModes.EnFr or QuizModes.Listen => new(given is null ? null : FrenchMistake(q.Verb, given[0]), []),
            _ => new(given is null ? null : EnglishMistake(q, given[0]), [])
        };
    }

    // ---------- Verbes irréguliers ----------

    private string? ThreeFormsMistake(Verb verb, IReadOnlyList<string> given)
    {
        var past = AnswerChecker.NormalizeEnglish(given[0]);
        var participle = AnswerChecker.NormalizeEnglish(given[1]);
        var pastOk = AnswerChecker.CheckEnglish(given[0], verb.Past).Correct;
        var participleOk = AnswerChecker.CheckEnglish(given[1], verb.Participle).Correct;

        if (!pastOk && !participleOk && verb.Participle.Contains(past) && verb.Past.Contains(participle))
            return $"Tu as inversé les deux : « {participle} » est le prétérit et « {past} » le participe passé.";

        var parts = new List<string>();
        if (pastOk) parts.Add($"Ton prétérit « {past} » est juste.");
        else if (FormMistake(verb, past, isPast: true) is { } first) parts.Add(first);
        if (participleOk) parts.Add($"Ton participe passé « {participle} » est juste.");
        else if (FormMistake(verb, participle, isPast: false) is { } second) parts.Add(second);
        return parts.Count == 0 ? null : string.Join(' ', parts);
    }

    private string? FormMistake(Verb verb, string given, bool isPast)
    {
        var wanted = isPast ? "le prétérit" : "le participe passé";
        if (OwnForm(verb, given) is { } own) return $"« {given} » est {own}, pas {wanted}.";
        if (IsRegularized(verb, given)) return $"« {given} » : to {verb.Base} est irrégulier, on n'ajoute pas -ed.";
        if (OtherVerb(verb, given) is { } other) return other;
        var close = (isPast ? verb.Past : verb.Participle).FirstOrDefault(f => IsTypo(f, given));
        return close is null ? null : $"« {given} » : tu y es presque, mais ça s'écrit « {close} ».";
    }

    private List<string> ThreeFormsRules(Verb verb)
    {
        var (past, participle) = (verb.Past[0], verb.Participle[0]);
        return
        [
            verb.Base == "be"
                ? "Prétérit : was avec I / he / she / it, were avec you / we / they."
                : $"Prétérit ({past}) : action passée et terminée, il s'emploie seul → she {past}.",
            $"Participe passé ({participle}) : il s'emploie après have, has ou had → she has {participle}.",
            Pattern(verb)
        ];
    }

    /// <summary>Le modèle suivi par le verbe, avec d'autres verbes du jeu qui changent de la même façon.</summary>
    private string Pattern(Verb verb)
    {
        var (b, past, participle) = (verb.Base, verb.Past[0], verb.Participle[0]);
        if (b == "read") return "Les trois formes s'écrivent pareil, mais le prétérit et le participe passé se prononcent « red ».";

        var vowels = IsVowelShift(verb);
        var shape = vowels ? "La voyelle change : i → a → u"
            : b == past && b == participle ? "Les trois formes sont identiques"
            : past == participle ? "Le prétérit et le participe passé sont identiques"
            : b == participle ? "Le participe passé est identique à la base"
            : b == past ? "Le prétérit est identique à la base"
            : "Les trois formes sont différentes";
        var peers = data.Verbs
            .Where(v => v != verb && v.Irregular && v.Base != "read" && (vowels ? IsVowelShift(v) : Endings(v) == Endings(verb)))
            .Take(MaxPeers).Select(Forms).ToList();
        return peers.Count == 0 ? $"{shape} : {Forms(verb)}." : $"{shape} : {Forms(verb)}. Même modèle : {string.Join(" ; ", peers)}.";
    }

    private static string Forms(Verb v) => $"{v.Base} → {v.Past[0]} → {v.Participle[0]}";

    private static bool IsVowelShift(Verb v)
    {
        var i = v.Base.LastIndexOf('i');
        return i >= 0 && v.Past[0] == v.Base[..i] + "a" + v.Base[(i + 1)..] && v.Participle[0] == v.Base[..i] + "u" + v.Base[(i + 1)..];
    }

    /// <summary>Ce qui reste des trois formes sans leur début commun : know et grow donnent tous deux (ow, ew, own).</summary>
    private static (string, string, string) Endings(Verb v)
    {
        var (b, past, participle) = (v.Base, v.Past[0], v.Participle[0]);
        var n = 0;
        while (n < b.Length && n < past.Length && n < participle.Length && b[n] == past[n] && b[n] == participle[n]) n++;
        return (b[n..], past[n..], participle[n..]);
    }

    // ---------- Conjugaison ----------

    private string? ConjugationMistake(Question q, string raw)
    {
        var (verb, tense, subject, form) = (q.Verb, q.Tense!, q.Subject!, q.Form!);
        var readings = AnswerChecker.ExpandContractions(AnswerChecker.Clean(raw)).Distinct().ToList();
        var keys = readings.Select(r => Key(r, subject)).ToHashSet();
        var shown = raw.Trim();
        var expected = q.Accepted[0][0];
        var auxiliary = Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Interrogative)[0].Split(' ')[0];

        bool Matches(Verb v, string tenseId, string who, string how) =>
            Conjugator.Conjugate(v, tenseId, who, how).Any(s => keys.Contains(Key(s, who)));

        var words = readings[0].Split(' ');
        if (!words.Contains(subject.ToLowerInvariant()) && Conjugator.Subjects.FirstOrDefault(s => words.Contains(s.ToLowerInvariant())) is { } wrongSubject)
            return $"Tu as utilisé « {wrongSubject} », mais le sujet demandé est « {subject} ».";

        // Bons mots, mauvais ordre : seule la question peut échouer ainsi.
        if (form == VerbForms.Interrogative && Matches(verb, tense.Id, subject, form))
            return $"Les mots sont bons, mais pas leur ordre : dans une question, « {auxiliary} » passe avant « {subject} ».";

        foreach (var other in new[] { VerbForms.Affirmative, VerbForms.Negative, VerbForms.Interrogative }.Where(f => f != form))
            if (Matches(verb, tense.Id, subject, other))
                return $"Le temps est bon, mais tu as écrit {FormName(other)} : on te demande {FormName(form)}.";

        if (Conjugator.Subjects.Any(s => s != subject && Matches(verb, tense.Id, s, form)))
            return $"Le temps est bon, mais l'accord avec « {subject} » est faux : on dit « {expected} ».";

        if (data.Tenses.FirstOrDefault(t => t != tense && Matches(verb, t.Id, subject, form)) is { } otherTense)
            return $"« {shown} » est du {otherTense.Name} ({otherTense.LocalName}), pas du {tense.Name}.";

        if (WrongVerbForm(verb, tense, auxiliary, v => Matches(v, tense.Id, subject, form)) is { } wrongForm) return wrongForm;

        var expectedKeys = q.Accepted[0].Select(s => Key(s, subject)).ToList();
        if (expectedKeys.Any(k => k.Split(' ').Contains(auxiliary) && keys.Contains(Without(k, auxiliary))))
            return $"Il manque l'auxiliaire « {auxiliary} ».";

        return expectedKeys.Any(k => keys.Any(given => IsTypo(k, given)))
            ? $"Tu y es presque : vérifie l'orthographe de « {expected} »."
            : null;
    }

    /// <summary>Rejoue la conjugaison avec une mauvaise forme du verbe pour retrouver l'erreur commise.</summary>
    private static string? WrongVerbForm(Verb verb, Tense tense, string auxiliary, Func<Verb, bool> matches)
    {
        var (past, participle, gerund) = (verb.Past[0], verb.Participle[0], verb.Gerund[0]);
        List<string> regular = [Regularize(verb.Base)];

        if (verb.Irregular && (matches(verb with { Past = regular }) || matches(verb with { Participle = regular })))
            return $"To {verb.Base} est irrégulier, on n'ajoute pas -ed : {Forms(verb)}.";
        if (matches(verb with { Participle = verb.Past }))
            return $"« {past} » est le prétérit. Après have, has ou had, il faut le participe passé : {participle}.";
        if (matches(verb with { Participle = [verb.Base] }))
            return $"« {verb.Base} » est la base verbale. Après have, has ou had, il faut le participe passé : {participle}.";
        if (matches(verb with { Participle = verb.Gerund }))
            return $"« {gerund} » est la forme en -ing. Ici, il faut le participe passé : {participle}.";
        if (matches(verb with { Past = verb.Participle }))
            return $"« {participle} » est le participe passé, il ne s'emploie pas seul. Le prétérit est « {past} ».";
        if (matches(verb with { Past = [verb.Base] }))
            return $"« {verb.Base} » est la base verbale. Au prétérit, il faut « {past} ».";
        if (matches(verb with { Gerund = [verb.Base] }) || matches(verb with { Gerund = verb.Past }) || matches(verb with { Gerund = verb.Participle }))
            return $"Dans un temps continu, le verbe prend -ing : {gerund}.";

        // « be » se conjugue sans do / did aux temps simples : la règle de la base verbale ne le concerne pas.
        if (verb.Base == "be" && (tense.Id is "present-simple" or "past-simple")) return null;
        foreach (var wrong in verb.Past.Concat(verb.Participle).Append(verb.ThirdPerson).Append(gerund).Where(f => f != verb.Base))
            if (matches(verb with { Base = wrong }))
                return $"Après « {(tense.Id == "near-future" ? "going to" : auxiliary)} », le verbe reste à la base verbale : {verb.Base}, pas {wrong}.";
        return null;
    }

    private List<string> ConjugationRules(Question q)
    {
        var (verb, tense, subject, form) = (q.Verb, q.Tense!, q.Subject!, q.Form!);
        List<string> rules = [$"{tense.Name} : {char.ToLowerInvariant(tense.Usage[0])}{tense.Usage[1..]}"];

        var auxiliary = Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Interrogative)[0].Split(' ')[0];
        var simple = tense.Id is "present-simple" or "past-simple";
        if (form == VerbForms.Affirmative)
            rules.Add(simple && verb.Base == "be" ? $"Avec « {subject} », be devient « {auxiliary} »." : $"Construction : {tense.Formula}.");
        else
        {
            var order = form == VerbForms.Negative ? $"{subject} + {auxiliary} + not" : $"{auxiliary} + {subject}";
            var kind = form == VerbForms.Negative ? "Négation" : "Question";
            rules.Add(simple && verb.Base == "be" ? $"{kind} : {order}. Be n'a pas besoin de do / did."
                : simple ? $"{kind} : {order} + base verbale. « {auxiliary} » porte déjà le temps, donc le verbe ne change pas."
                : $"{kind} : {order} + le reste du groupe verbal.");
        }

        var usesIrregular = tense.Id == "past-simple" ? form == VerbForms.Affirmative : tense.Id.Contains("perfect") && !tense.Continuous;
        if (verb.Irregular && verb.Base != "be" && usesIrregular) rules.Add($"Verbe irrégulier : {Forms(verb)}.");
        return rules;
    }

    private static string FormName(string form) => form switch
    {
        VerbForms.Negative => "une négation",
        VerbForms.Interrogative => "une question",
        _ => "une affirmation"
    };

    /// <summary>La phrase sans son sujet, pour comparer « she has gone » et « has gone ».</summary>
    private static string Key(string sentence, string subject) => Without(sentence.ToLowerInvariant(), subject.ToLowerInvariant());

    private static string Without(string sentence, string word)
    {
        var words = sentence.Split(' ').ToList();
        words.Remove(word);
        return string.Join(' ', words);
    }

    // ---------- Traduction ----------

    private string? FrenchMistake(Verb verb, string raw)
    {
        var accepted = verb.Meanings.Select(AnswerChecker.NormalizeFrench).ToHashSet();
        var wrong = AnswerChecker.SplitAlternatives(raw).FirstOrDefault(p => !accepted.Contains(AnswerChecker.NormalizeFrench(p)));
        if (wrong is null) return null;
        var key = AnswerChecker.NormalizeFrench(wrong);
        var owners = data.Verbs.Where(v => v.Meanings.Any(f => AnswerChecker.NormalizeFrench(f) == key)).Take(MaxPeers).Select(v => "to " + v.Base).ToList();
        return owners.Count > 0
            ? $"« {wrong} » se dit plutôt {string.Join(" ou ", owners)}."
            : $"« {wrong} » ne fait pas partie des sens de to {verb.Base}.";
    }

    private string? EnglishMistake(Question q, string raw)
    {
        var given = AnswerChecker.NormalizeEnglish(raw);
        if (data.Verbs.FirstOrDefault(v => v.Base == given) is { } other)
            return $"« to {given} » veut dire {string.Join(", ", other.Meanings)}.";
        if (OwnForm(q.Verb, given) is { } own) return $"C'est le bon verbe, mais « {given} » est {own}. On te demande la base verbale : {q.Verb.Base}.";
        if (OtherVerb(q.Verb, given) is { } form) return form;
        var close = q.Accepted[0].FirstOrDefault(a => IsTypo(a, given));
        return close is null ? null : $"Tu y es presque : ça s'écrit « {close} ».";
    }

    // ---------- Dictée ----------

    private string? DictationMistake(Question q, string raw)
    {
        var (given, heard) = (AnswerChecker.NormalizeEnglish(raw), q.Accepted[0][0]);
        if (OwnForm(q.Verb, given) is { } own) return $"C'est le bon verbe, mais « {given} » est {own}. On entend « {heard} ».";
        if (OtherVerb(q.Verb, given) is { } other) return other;
        return IsTypo(heard, given) ? $"Tu y es presque : ça s'écrit « {heard} »." : null;
    }

    private static List<string> DictationRules(Question q) =>
        [$"Phrase entière : {q.Verb.Example}", $"« {q.Accepted[0][0]} » est {OwnForm(q.Verb, q.Accepted[0][0])} de to {q.Verb.Base}."];

    // ---------- Reconnaissance des formes ----------

    private static string? OwnForm(Verb v, string given) =>
        given == v.Base ? "la base verbale"
        : v.Past.Contains(given) ? "le prétérit"
        : v.Participle.Contains(given) ? "le participe passé"
        : v.Gerund.Contains(given) ? "la forme en -ing"
        : given == v.ThirdPerson ? "la forme du présent avec he / she / it"
        : null;

    private string? OtherVerb(Verb verb, string given) => data.Verbs
        .Where(v => v != verb).Select(v => (Verb: v, Form: OwnForm(v, given))).FirstOrDefault(x => x.Form is not null) is { Form: { } form } found
        ? $"« {given} » est {form} d'un autre verbe : to {found.Verb.Base} ({found.Verb.Meanings[0]})."
        : null;

    private static bool IsRegularized(Verb v, string given) => v.Irregular && (given == Regularize(v.Base) || given == v.Base + "ed");
    private static string Regularize(string verb) => verb + (verb.EndsWith('e') ? "d" : "ed");
    private static bool IsTypo(string expected, string given) => expected.Length >= 4 && AnswerChecker.Distance(expected, given) == 1;
}
