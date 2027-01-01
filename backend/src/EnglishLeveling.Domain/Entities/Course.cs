namespace EnglishLeveling.Domain.Entities;

public static class UnitKinds
{
    public const string Strategy = "strategy";
    public const string Grammar = "grammar";
    public const string Vocabulary = "vocabulary";
    public const string Listening = "listening";
    public const string Reading = "reading";
    public const string Exam = "exam";
}

/// <param name="Target">Score TOEIC visé (sur 990) à la fin de ce parcours.</param>
public sealed record Course(string Rank, string Title, string Cefr, int Target, string Intro, List<CourseUnit> Units);

/// <summary>Une leçon, un entraînement ou un test blanc.</summary>
public sealed record CourseUnit(string Id, string Kind, string Title, string Intro)
{
    public List<LessonPoint> Points { get; init; } = [];
    public string? Trap { get; init; }
    public List<Word> Words { get; init; } = [];
    public List<ExerciseGroup> Groups { get; init; } = [];
}

public sealed record LessonPoint(string Title, string Text, List<Translated> Examples);
public sealed record Translated(string Text, string Meaning);
public sealed record Word(string Text, string Meaning, string Example);

/// <summary>Questions qui partagent un enregistrement ou un document.</summary>
/// <param name="Part">Partie du TOEIC (2 à 7), ou 0 hors format.</param>
public sealed record ExerciseGroup(int Part, List<Exercise> Questions)
{
    public List<AudioLine> Audio { get; init; } = [];
    public string? Passage { get; init; }
}

/// <param name="Voice">W, W2 (femmes) ou M (homme).</param>
public sealed record AudioLine(string Voice, string Text);

/// <param name="Choices">La bonne réponse est toujours la première ; l'ordre est mélangé avant l'envoi.</param>
public sealed record Exercise(string Prompt, List<string> Choices, string Why);
