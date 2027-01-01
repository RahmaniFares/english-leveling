namespace EnglishLeveling.Domain.Entities;

/// <param name="Context">Suite de la phrase dans les exemples ; {my} suit le sujet.</param>
/// <param name="Actor">Sujet imposé (« the sun ») quand une personne ne convient pas.</param>
/// <param name="Punctual">Action trop brève pour un temps continu naturel.</param>
/// <param name="Mime">Présent si une scène animée montre ce verbe : les autres verbes anglais qu'on peut y voir.</param>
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
    List<string> French,
    string Example,
    string Context = "",
    string? Actor = null,
    bool Punctual = false,
    List<string>? Mime = null);
