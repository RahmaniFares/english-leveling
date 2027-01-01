namespace EnglishLeveling.Application.Dtos.Codex;

public sealed record VerbDto(
    string Id, string Rank, string Base, string Past, string Participle, string Gerund, bool Irregular,
    IReadOnlyList<string> Meanings, string Example, int Mastery, int Correct, int Wrong, bool Extracted, string Soldier);

public sealed record VerbTableDto(string Id, string Base, bool Stative, IReadOnlyList<TenseTableDto> Tenses);
public sealed record TenseTableDto(string Name, string LocalName, IReadOnlyList<string> Lines, string Negative, string Question);

public sealed record TenseDto(
    string Id, string Rank, string Name, string LocalName, string Formula, string Usage, string Example, string ExampleMeaning, string Tip, DrillDto Drill);

/// <summary>Jauge d'un temps : phrases écrites correctement au moins une fois.</summary>
/// <param name="Missed">Phrases ratées, pas encore corrigées.</param>
public sealed record DrillDto(int Done, int Total, int Missed, IReadOnlyList<DrillFormDto> Forms);
public sealed record DrillFormDto(string Form, int Done, int Total);
