using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

public static class VerbForms
{
    public const string Affirmative = "affirmative";
    public const string Negative = "negative";
    public const string Interrogative = "interrogative";
}

/// <summary>Conjugue n'importe quel verbe à n'importe quel temps, personne et forme.</summary>
public static class Conjugator
{
    public static readonly string[] Subjects = ["I", "you", "he", "she", "we", "they"];

    /// <summary>Phrases correctes, forme principale d'abord, puis les variantes (got / gotten, learned / learnt...).</summary>
    public static List<string> Conjugate(Verb verb, string tenseId, string subject, string form)
    {
        var (auxiliary, rest) = Split(verb, tenseId, subject, form);
        return rest.Select(r => string.Join(' ', (form switch
        {
            VerbForms.Interrogative => new[] { auxiliary, subject, r },
            VerbForms.Negative => [subject, auxiliary, "not", r],
            _ => [subject, auxiliary, r]
        }).Where(w => w.Length > 0))).Distinct().ToList();
    }

    public static string Display(string sentence, string form) =>
        char.ToUpperInvariant(sentence[0]) + sentence[1..] + (form == VerbForms.Interrogative ? "?" : "");

    private static (string Auxiliary, List<string> Verbs) Split(Verb verb, string tenseId, string subject, string form)
    {
        var third = subject is "he" or "she" or "it";
        var isBe = verb.Base == "be";
        var am = subject == "I" ? "am" : third ? "is" : "are";
        var was = subject == "I" || third ? "was" : "were";
        var have = third ? "has" : "have";
        var plain = form == VerbForms.Affirmative;

        return tenseId switch
        {
            "present-simple" when isBe => (am, [""]),
            "present-simple" => plain ? ("", [third ? verb.ThirdPerson : verb.Base]) : (third ? "does" : "do", [verb.Base]),
            "past-simple" when isBe => (was, [""]),
            "past-simple" => plain ? ("", verb.Past) : ("did", [verb.Base]),
            "future-simple" => ("will", [verb.Base]),
            "present-continuous" => (am, verb.Gerund),
            "near-future" => (am, ["going to " + verb.Base]),
            "past-continuous" => (was, verb.Gerund),
            "present-perfect" => (have, verb.Participle),
            "conditional" => ("would", [verb.Base]),
            "past-perfect" => ("had", verb.Participle),
            "present-perfect-continuous" => (have, Prefix("been ", verb.Gerund)),
            "conditional-perfect" => ("would", Prefix("have ", verb.Participle)),
            "future-continuous" => ("will", Prefix("be ", verb.Gerund)),
            "future-perfect" => ("will", Prefix("have ", verb.Participle)),
            "past-perfect-continuous" => ("had", Prefix("been ", verb.Gerund)),
            _ => throw new ArgumentOutOfRangeException(nameof(tenseId), tenseId, "Temps inconnu.")
        };
    }

    private static List<string> Prefix(string prefix, List<string> forms) => forms.Select(f => prefix + f).ToList();
}
