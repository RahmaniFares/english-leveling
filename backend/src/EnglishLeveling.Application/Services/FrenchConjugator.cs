using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

/// <summary>
/// Conjugaison française. Les formes simples viennent des tableaux de chaque verbe ; ce qui les entoure se construit ici :
/// auxiliaire et accord, pronom réfléchi, « ne… pas », « est-ce que » ou inversion, élision.
/// </summary>
public static class FrenchConjugator
{
    public static readonly string[] Subjects = ["je", "tu", "il", "elle", "nous", "vous", "ils", "elles"];

    private static readonly string[] Reflexives = ["me", "te", "se", "nous", "vous", "se"];
    private static readonly string[] Elided = ["je", "ne", "me", "te", "se", "de", "que"];
    private const string Vowels = "aeiouyhàâéèêëîïôûùœ";

    private static readonly VerbTables Avoir = new(
        ["ai", "as", "a", "avons", "avez", "ont"],
        ["avais", "avais", "avait", "avions", "aviez", "avaient"],
        ["aurai", "auras", "aura", "aurons", "aurez", "auront"],
        ["aurais", "aurais", "aurait", "aurions", "auriez", "auraient"],
        ["aie", "aies", "ait", "ayons", "ayez", "aient"],
        ["eus", "eus", "eut", "eûmes", "eûtes", "eurent"]);

    private static readonly VerbTables Etre = new(
        ["suis", "es", "est", "sommes", "êtes", "sont"],
        ["étais", "étais", "était", "étions", "étiez", "étaient"],
        ["serai", "seras", "sera", "serons", "serez", "seront"],
        ["serais", "serais", "serait", "serions", "seriez", "seraient"],
        ["sois", "sois", "soit", "soyons", "soyez", "soient"],
        ["fus", "fus", "fut", "fûmes", "fûtes", "furent"]);

    private static readonly string[] Aller = ["vais", "vas", "va", "allons", "allez", "vont"];
    private static readonly string[] Venir = ["viens", "viens", "vient", "venons", "venez", "viennent"];

    public static bool IsSubjunctive(string tenseId) => tenseId.StartsWith("subjonctif");

    /// <summary>Une question directe ne se pose pas au subjonctif.</summary>
    public static bool Supports(string tenseId, string form) => form != VerbForms.Interrogative || !IsSubjunctive(tenseId);

    /// <summary>Temps composé : un auxiliaire et un participe passé.</summary>
    public static bool IsCompound(string tenseId) => AuxiliaryTable(tenseId) is not null;

    /// <summary>Phrases correctes, la forme à montrer d'abord, puis les autres accords, orthographes et tournures possibles.</summary>
    public static List<string> Conjugate(Verb verb, string tenseId, string subject, string form) =>
        Sentences(verb, tenseId, subject, form, Join);

    /// <summary>La même phrase sans élision (« je ai mangé »), pour reconnaître cette erreur.</summary>
    internal static List<string> WithoutElision(Verb verb, string tenseId, string subject, string form) =>
        Sentences(verb, tenseId, subject, form, words => string.Join(' ', words));

    private static List<string> Sentences(Verb verb, string tenseId, string subject, string form, Func<IEnumerable<string>, string> join)
    {
        var person = PersonOf(subject);
        var groups = Groups(verb, tenseId, subject, person).ToList();
        var that = IsSubjunctive(tenseId) ? new[] { "que" } : [];
        IEnumerable<string> sentences = form switch
        {
            VerbForms.Interrogative => groups.Select(g => join(["est-ce", "que", subject, .. g.Clitic, g.Finite, .. g.Rest]))
                .Concat(groups.SelectMany(g => Inversions(verb, tenseId, subject, g).Select(i => join([.. g.Clitic, i, .. g.Rest])))),
            VerbForms.Negative => groups.Select(g => join([.. that, subject, "ne", .. g.Clitic, g.Finite, "pas", .. g.Rest])),
            _ => groups.Select(g => join([.. that, subject, .. g.Clitic, g.Finite, .. g.Rest]))
        };
        return sentences.Distinct().ToList();
    }

    /// <param name="Clitic">Pronom réfléchi placé avant le verbe conjugué, ou rien.</param>
    /// <param name="Finite">Le mot conjugué : le verbe ou son auxiliaire.</param>
    /// <param name="Rest">Ce qui suit « pas » : participe passé ou infinitif.</param>
    private sealed record Group(string[] Clitic, string Finite, string[] Rest);

    private static IEnumerable<Group> Groups(Verb verb, string tenseId, string subject, int person)
    {
        string[] clitic = verb.Pronominal ? [Reflexives[person]] : [];
        var infinitive = Infinitive(verb);
        if (tenseId == "futur-proche") return [new Group([], Aller[person], [.. clitic, infinitive])];
        if (tenseId == "passe-recent") return [new Group([], Venir[person], ["de", .. clitic, infinitive])];
        if (AuxiliaryTable(tenseId) is { } pick)
        {
            var auxiliary = pick(verb.Etre ? Etre : Avoir)[person];
            return verb.Participle.SelectMany(p => verb.Etre ? Agreements(p, subject) : [p]).Select(p => new Group(clitic, auxiliary, [p]));
        }
        return new[] { verb.Forms!, verb.Variant }.OfType<VerbTables>().Select(t => new Group(clitic, SimpleTable(tenseId, t)[person], []));
    }

    /// <summary>« mange-t-il », « avons-nous ». Avec je, l'inversion ne se fait pas après un -e (« mange-je »).</summary>
    private static IEnumerable<string> Inversions(Verb verb, string tenseId, string subject, Group group)
    {
        var finite = group.Finite;
        if (subject == "je" && tenseId == "present" && finite == "peux") finite = "puis";
        if (subject == "je" && finite.EndsWith('e')) yield break;
        var link = subject is "il" or "elle" && finite[^1] is not ('t' or 'd') ? "-t-" : "-";
        yield return finite + link + subject;
    }

    /// <summary>Accord avec le sujet : « je » peut être un homme ou une femme, « vous » une ou plusieurs personnes.</summary>
    internal static IEnumerable<string> Agreements(string participle, string subject)
    {
        var feminine = participle + "e";
        var plural = participle.EndsWith('s') ? participle : participle + "s";
        return subject switch
        {
            "je" or "tu" => [participle, feminine],
            "il" => [participle],
            "elle" => [feminine],
            "nous" => [plural, feminine + "s"],
            "vous" => [plural, feminine + "s", participle, feminine],
            "ils" => [plural],
            _ => [feminine + "s"]
        };
    }

    private static Func<VerbTables, List<string>>? AuxiliaryTable(string tenseId) => tenseId switch
    {
        "passe-compose" => t => t.Present,
        "plus-que-parfait" => t => t.Imperfect,
        "futur-anterieur" => t => t.Future,
        "conditionnel-passe" => t => t.Conditional,
        "subjonctif-passe" => t => t.Subjunctive,
        "passe-anterieur" => t => t.PastHistoric,
        _ => null
    };

    private static List<string> SimpleTable(string tenseId, VerbTables t) => tenseId switch
    {
        "present" => t.Present,
        "imparfait" => t.Imperfect,
        "futur-simple" => t.Future,
        "conditionnel-present" => t.Conditional,
        "subjonctif-present" => t.Subjunctive,
        "passe-simple" => t.PastHistoric,
        _ => throw new ArgumentOutOfRangeException(nameof(tenseId), tenseId, "Temps inconnu.")
    };

    /// <summary>« se lever » donne « lever ».</summary>
    public static string Infinitive(Verb verb) => !verb.Pronominal ? verb.Base : verb.Base[(verb.Base.StartsWith("s'") ? 2 : 3)..];

    /// <summary>La phrase sans « que » ni sujet : « j'ai mangé » donne « ai mangé ».</summary>
    public static string WithoutSubject(string sentence, string subject)
    {
        var rest = sentence.StartsWith("que ") ? sentence[4..] : sentence.StartsWith("qu'") ? sentence[3..] : sentence;
        return rest.StartsWith(subject + " ") ? rest[(subject.Length + 1)..] : subject == "je" && rest.StartsWith("j'") ? rest[2..] : rest;
    }

    internal static string Attach(string start, string group)
    {
        var vowel = Vowels.Contains(group[0]);
        if (!vowel && start.EndsWith("j'", StringComparison.OrdinalIgnoreCase)) return start[..^1] + "e " + group;
        return vowel && start.EndsWith("je ", StringComparison.OrdinalIgnoreCase) ? start[..^2] + "'" + group : start + group;
    }

    private static int PersonOf(string subject) => subject switch
    {
        "je" => 0, "tu" => 1, "il" or "elle" => 2, "nous" => 3, "vous" => 4, "ils" or "elles" => 5,
        _ => throw new ArgumentOutOfRangeException(nameof(subject), subject, "Sujet inconnu.")
    };

    /// <summary>Assemble les mots avec les élisions : je + ai = j'ai, ne + est = n'est, que + il = qu'il.</summary>
    internal static string Join(IEnumerable<string> words)
    {
        var text = "";
        string? last = null;
        foreach (var word in words)
        {
            if (last is not null) text = Elided.Contains(last) && Vowels.Contains(word[0]) ? text[..^1] + "'" : text + " ";
            text += word;
            last = word;
        }
        return text;
    }
}
