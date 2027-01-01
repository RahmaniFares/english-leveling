using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

/// <summary>Fabrique une phrase d'exemple avec un verbe, à un temps tiré au hasard.</summary>
public static class ExampleMaker
{
    private static readonly Dictionary<string, string> Possessives = new()
    {
        ["I"] = "my", ["you"] = "your", ["he"] = "his", ["she"] = "her", ["we"] = "our", ["they"] = "their", ["it"] = "its"
    };

    /// <summary>Un repère de temps, pour que la phrase soit naturelle et que l'emploi du temps se comprenne.</summary>
    private static readonly Dictionary<string, string> Openings = new()
    {
        ["present-simple"] = "Sometimes, ",
        ["past-simple"] = "Yesterday, ",
        ["future-simple"] = "Tomorrow, ",
        ["present-continuous"] = "Right now, ",
        ["past-continuous"] = "At that moment, ",
        ["conditional"] = "In that case, ",
        ["past-perfect"] = "By then, ",
        ["present-perfect-continuous"] = "Lately, ",
        ["conditional-perfect"] = "Otherwise, ",
        ["future-continuous"] = "This time tomorrow, ",
        ["future-perfect"] = "By next week, ",
        ["past-perfect-continuous"] = "Before that, "
    };

    private static readonly string[] FrenchOwners = ["je", "tu", "il", "nous", "vous", "ils"];
    private static readonly Dictionary<string, string[]> FrenchPossessives = new()
    {
        ["{mon}"] = ["mon", "ton", "son", "notre", "votre", "leur"],
        ["{ma}"] = ["ma", "ta", "sa", "notre", "votre", "leur"],
        ["{mes}"] = ["mes", "tes", "ses", "nos", "vos", "leurs"]
    };

    private static readonly Dictionary<string, string> FrenchOpenings = new()
    {
        ["present"] = "D'habitude, ",
        ["passe-compose"] = "Hier, ",
        ["futur-proche"] = "Tout à l'heure, ",
        ["imparfait"] = "Avant, ",
        ["futur-simple"] = "Demain, ",
        ["conditionnel-present"] = "Dans ce cas, ",
        ["plus-que-parfait"] = "Ce jour-là, ",
        ["subjonctif-present"] = "Il se peut ",
        ["futur-anterieur"] = "D'ici lundi, ",
        ["conditionnel-passe"] = "Avec plus de temps, ",
        ["subjonctif-passe"] = "Il se peut ",
        ["passe-simple"] = "Ce jour-là, ",
        // Ce temps ne s'emploie que pour une action suivie d'une autre.
        ["passe-anterieur"] = "Quand "
    };

    public static TenseExampleDto Create(Verb verb, IReadOnlyList<Tense> tenses, Random random)
    {
        var usable = tenses.Where(t => !t.Continuous || !(verb.Stative || verb.Punctual)).ToList();
        var subject = verb.Actor is null ? Conjugator.Subjects[random.Next(Conjugator.Subjects.Length)] : Conjugator.ActorSubject;
        return Create(verb, usable[random.Next(usable.Count)], subject);
    }

    public static TenseExampleDto Create(Verb verb, Tense tense, string subject)
    {
        if (Learning.IsFrench) return CreateFrench(verb, tense, subject);
        var group = Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Affirmative)[0][(subject.Length + 1)..];
        // « Sometimes, she knows the answer » sonne faux : un verbe d'état se passe de repère au présent.
        var opening = verb.Stative && tense.Id == "present-simple" ? "" : Openings.GetValueOrDefault(tense.Id, "");
        var before = $"{opening}{verb.Actor ?? subject} ";
        var after = verb.Context.Length == 0 ? "." : $" {verb.Context.Replace("{my}", Possessives[subject])}.";
        return new TenseExampleDto(char.ToUpperInvariant(before[0]) + before[1..], group, after, tense.Name, tense.LocalName);
    }

    private static TenseExampleDto CreateFrench(Verb verb, Tense tense, string subject)
    {
        var sentence = Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Affirmative)[0];
        var group = FrenchConjugator.WithoutSubject(sentence, subject);
        var start = sentence[..^group.Length];
        // « Il se peut que le lac ait gelé » : une chose remplace le pronom, et « que » retrouve son e.
        if (verb.Actor is not null) start = (start.StartsWith("qu") ? "que " : "") + verb.Actor + " ";
        var opening = verb.Stative && tense.Id == "present" ? "" : FrenchOpenings.GetValueOrDefault(tense.Id, "");
        var before = opening + start;
        var person = Array.IndexOf(FrenchOwners, subject.Replace("elle", "il"));
        var context = FrenchPossessives.Aggregate(verb.Context, (text, p) => text.Replace(p.Key, p.Value[person]));
        var after = (context.Length == 0 ? "" : " " + context) + (tense.Id == "passe-anterieur" ? ", la nuit tomba." : ".");
        return new TenseExampleDto(char.ToUpperInvariant(before[0]) + before[1..], group, after, tense.Name, tense.LocalName);
    }
}
