using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Dtos.Courses;

public sealed record CoursesDto(
    IReadOnlyList<CourseDto> Courses, int Mistakes, string Suggested, bool Placed, int DueWords, int KnownWords, int TotalWords,
    IReadOnlyList<SimulationScore> Simulations);
public sealed record CourseDto(string Rank, string Title, string Cefr, int Target, string Intro, int Done, IReadOnlyList<UnitSummaryDto> Units);

/// <param name="Best">Meilleur résultat en pourcentage, null si jamais essayé.</param>
public sealed record UnitSummaryDto(string Id, string Kind, string Title, string Intro, int Questions, int? Best, bool Done);

public sealed record LessonDto(
    string Id, string Rank, string Kind, string Title, string Intro, IReadOnlyList<LessonPoint> Points, string? Trap,
    IReadOnlyList<Word> Words, int Questions, int? Best, bool Done, string? NextId);

/// <param name="UnitId">Une unité de cours, ou « review », « words », « placement », « simulation ».</param>
public sealed record StartTrainingRequest(string UnitId);
public sealed record TrainingAnswerRequest(int Index, int Choice);

public sealed record TrainingDto(
    Guid SessionId, string UnitId, string Kind, string Rank, string Title, int Seconds, int Total,
    IReadOnlyList<TrainingGroupDto> Groups, IReadOnlyList<SavedAnswerDto> Answers);
/// <summary>Réponse déjà donnée, renvoyée quand on reprend un entraînement interrompu.</summary>
public sealed record SavedAnswerDto(int Index, int Choice, TrainingFeedbackDto Feedback);
public sealed record TrainingGroupDto(int Part, IReadOnlyList<AudioLine> Audio, string? Passage, IReadOnlyList<TrainingQuestionDto> Questions);
public sealed record TrainingQuestionDto(int Index, string Prompt, IReadOnlyList<string> Choices);

/// <summary>Correction immédiate. Pendant un test blanc, tout est null : rien n'est révélé avant la fin.</summary>
public sealed record TrainingFeedbackDto(bool? Correct, int? Right, string? Why);

public sealed record TrainingResultDto(
    string UnitId, string Kind, int Correct, int Total, int Percent, bool Passed, bool FirstPass, int Xp, int Gold,
    IReadOnlyList<PartScoreDto> Parts, IReadOnlyList<CorrectionDto> Corrections, IReadOnlyList<GameEventDto> Events, string? Suggested);
public sealed record PartScoreDto(int Part, int Correct, int Total);
public sealed record CorrectionDto(int Part, string Prompt, string? Given, string Expected, string Why);
