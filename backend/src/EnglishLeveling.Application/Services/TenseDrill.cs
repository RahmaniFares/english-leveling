using EnglishLeveling.Application.Dtos.Codex;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

/// <summary>Une phrase à savoir écrire : un verbe, une forme, et les sujets possibles.</summary>
/// <param name="Bit">Sa place dans la sauvegarde (voir <see cref="DrillRecord"/>).</param>
public sealed record DrillCase(Verb Verb, string Form, int Bit, string[] Subjects);

/// <summary>
/// Entraînement complet d'un temps : chaque verbe à l'affirmation, à la négation et à la question.
/// Les personnes tournent d'un verbe et d'une forme à l'autre, pour que tous les accords soient travaillés.
/// </summary>
public static class TenseDrill
{
    private const int Affirmative = 1, Negative = 2, Interrogative = 4, ThirdPerson = 8, Plural = 8, ThirdPlural = 16;
    private static readonly string[][] Agreements = [["he", "she"], ["I"], ["you", "we", "they"]];
    private static readonly string[][] FrenchPeople = [["je"], ["nous"], ["il", "elle"], ["tu"], ["ils", "elles"], ["vous"]];

    public static List<DrillCase> Cases(Tense tense, IReadOnlyList<Verb> verbs) => verbs
        .SelectMany((v, i) => tense.Continuous && v.Stative ? [] : Learning.IsFrench ? FrenchCasesOf(v, i, tense) : CasesOf(v, i, tense)).ToList();

    private static IEnumerable<DrillCase> FrenchCasesOf(Verb verb, int i, Tense tense)
    {
        // Au présent, le radical change souvent selon la personne (je viens, nous venons, ils viennent) : trois phrases à savoir.
        if (tense.Id == "present")
        {
            yield return new DrillCase(verb, VerbForms.Affirmative, Affirmative, ["je", "tu", "il", "elle"]);
            yield return new DrillCase(verb, VerbForms.Affirmative, Plural, ["nous", "vous"]);
            yield return new DrillCase(verb, VerbForms.Affirmative, ThirdPlural, ["ils", "elles"]);
        }
        else yield return new DrillCase(verb, VerbForms.Affirmative, Affirmative, FrenchPeople[i % 6]);
        yield return new DrillCase(verb, VerbForms.Negative, Negative, FrenchPeople[(i + 2) % 6]);
        if (Conjugator.Supports(tense.Id, VerbForms.Interrogative))
            yield return new DrillCase(verb, VerbForms.Interrogative, Interrogative, FrenchPeople[(i + 4) % 6]);
    }

    private static IEnumerable<DrillCase> CasesOf(Verb verb, int i, Tense tense)
    {
        // Au présent simple, le verbe lui-même change avec he / she : les deux formes sont à savoir.
        if (tense.Id == "present-simple")
        {
            yield return new DrillCase(verb, VerbForms.Affirmative, Affirmative, ["I", "you", "we", "they"]);
            yield return new DrillCase(verb, VerbForms.Affirmative, ThirdPerson, ["he", "she"]);
        }
        else yield return new DrillCase(verb, VerbForms.Affirmative, Affirmative, Agreements[i % 3]);
        yield return new DrillCase(verb, VerbForms.Negative, Negative, Agreements[(i + 1) % 3]);
        yield return new DrillCase(verb, VerbForms.Interrogative, Interrogative, Agreements[(i + 2) % 3]);
    }

    public static bool IsDone(Player p, Tense tense, DrillCase c) => Has(p.Drills.GetValueOrDefault(tense.Id)?.Done, c);
    public static bool IsMissed(Player p, Tense tense, DrillCase c) => Has(p.Drills.GetValueOrDefault(tense.Id)?.Missed, c);

    /// <summary>Une phrase réussie est acquise ; une phrase ratée reste à refaire. Renvoie vrai si la jauge avance.</summary>
    public static bool Mark(Player p, Tense tense, DrillCase c, bool correct)
    {
        if (IsDone(p, tense, c)) return false;
        if (!p.Drills.TryGetValue(tense.Id, out var record)) p.Drills[tense.Id] = record = new DrillRecord();
        if (!correct)
        {
            record.Missed[c.Verb.Id] = record.Missed.GetValueOrDefault(c.Verb.Id) | c.Bit;
            return false;
        }
        record.Done[c.Verb.Id] = record.Done.GetValueOrDefault(c.Verb.Id) | c.Bit;
        var missed = record.Missed.GetValueOrDefault(c.Verb.Id) & ~c.Bit;
        if (missed == 0) record.Missed.Remove(c.Verb.Id);
        else record.Missed[c.Verb.Id] = missed;
        return true;
    }

    public static DrillDto Progress(Player p, Tense tense, IReadOnlyList<Verb> verbs)
    {
        var cases = Cases(tense, verbs);
        var forms = cases.GroupBy(c => c.Form).Select(g => new DrillFormDto(g.Key, g.Count(c => IsDone(p, tense, c)), g.Count())).ToList();
        return new DrillDto(forms.Sum(f => f.Done), cases.Count, cases.Count(c => IsMissed(p, tense, c)), forms);
    }

    private static bool Has(Dictionary<string, int>? record, DrillCase c) => ((record?.GetValueOrDefault(c.Verb.Id) ?? 0) & c.Bit) != 0;
}
