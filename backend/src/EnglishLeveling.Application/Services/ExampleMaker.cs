using EnglishLeveling.Application.Dtos.Quizzes;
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

    public static TenseExampleDto Create(Verb verb, IReadOnlyList<Tense> tenses, Random random)
    {
        var usable = tenses.Where(t => !t.Continuous || !(verb.Stative || verb.Punctual)).ToList();
        var subject = verb.Actor is null ? Conjugator.Subjects[random.Next(Conjugator.Subjects.Length)] : "it";
        return Create(verb, usable[random.Next(usable.Count)], subject);
    }

    public static TenseExampleDto Create(Verb verb, Tense tense, string subject)
    {
        var group = Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Affirmative)[0][(subject.Length + 1)..];
        // « Sometimes, she knows the answer » sonne faux : un verbe d'état se passe de repère au présent.
        var opening = verb.Stative && tense.Id == "present-simple" ? "" : Openings.GetValueOrDefault(tense.Id, "");
        var before = $"{opening}{verb.Actor ?? subject} ";
        var after = verb.Context.Length == 0 ? "." : $" {verb.Context.Replace("{my}", Possessives[subject])}.";
        return new TenseExampleDto(char.ToUpperInvariant(before[0]) + before[1..], group, after, tense.Name, tense.NameFr);
    }
}
