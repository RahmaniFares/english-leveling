namespace EnglishLeveling.Domain.Entities;

/// <param name="Context">Suite de la phrase dans les exemples ; {my} suit le sujet.</param>
/// <param name="Actor">Sujet imposé (« the sun ») quand une personne ne convient pas.</param>
/// <param name="Punctual">Action trop brève pour un temps continu naturel.</param>
/// <param name="Past">Prétérit ; en français, le présent avec « je », première forme à savoir d'un verbe irrégulier.</param>
/// <param name="Gerund">Forme en -ing ; en français, en -ant.</param>
/// <param name="Mime">Présent si une scène animée montre ce verbe : les autres verbes qu'on peut y voir.</param>
/// <param name="Scene">Scène à jouer, quand elle ne porte pas l'identifiant du verbe.</param>
/// <param name="Forms">Français : les temps simples.</param>
/// <param name="Variant">Français : l'autre conjugaison admise (je paie / je paye).</param>
/// <param name="Etre">Français : se conjugue avec être aux temps composés.</param>
public sealed record Verb(
    string Id,
    string Rank,
    string Base,
    string ThirdPerson,
    List<string> Past,
    List<string> Participle,
    List<string> Gerund,
    bool Irregular,
    bool Stative,
    List<string> Meanings,
    string Example,
    string Context = "",
    string? Actor = null,
    bool Punctual = false,
    List<string>? Mime = null,
    string? Scene = null,
    VerbTables? Forms = null,
    VerbTables? Variant = null,
    bool Etre = false,
    bool Pronominal = false);

/// <summary>Temps simples d'un verbe français, dans l'ordre je, tu, il, nous, vous, ils.</summary>
public sealed record VerbTables(
    List<string> Present, List<string> Imperfect, List<string> Future, List<string> Conditional, List<string> Subjunctive, List<string> PastHistoric)
{
    public IEnumerable<string> All() => Present.Concat(Imperfect).Concat(Future).Concat(Conditional).Concat(Subjunctive).Concat(PastHistoric);
}
