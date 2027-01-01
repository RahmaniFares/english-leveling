using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Quizzes;

/// <summary>Entraînement en cours. Les corrigés restent côté serveur jusqu'à la réponse.</summary>
public sealed class TrainingSession
{
    public Guid Id { get; } = Guid.NewGuid();
    public required string UnitId { get; init; }
    public required string Kind { get; init; }
    public required string Title { get; init; }
    public required Rank Rank { get; init; }
    public required List<TrainingGroup> Groups { get; init; }
    /// <summary>Fin du chronomètre, seulement pour un test.</summary>
    public DateTimeOffset? EndsAt { get; set; }
    public Dictionary<int, int> Answers { get; } = [];
    public bool IsExam => Kind == UnitKinds.Exam;
    public IEnumerable<TrainingQuestion> Questions => Groups.SelectMany(g => g.Questions);
}

public sealed record TrainingGroup(int Part, List<AudioLine> Audio, string? Passage, List<TrainingQuestion> Questions);

/// <param name="Key">Identifiant stable, pour retrouver la question dans les révisions.</param>
public sealed record TrainingQuestion(int Index, string Key, int Part, string Prompt, List<string> Choices, int Right, string Why)
{
    public bool IsWord => Key.Contains(":w:");
}
