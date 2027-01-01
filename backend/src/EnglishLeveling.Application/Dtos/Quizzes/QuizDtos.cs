using EnglishLeveling.Application.Dtos.Codex;

namespace EnglishLeveling.Application.Dtos.Quizzes;

/// <param name="Mode">Un des modes de QuizModes : un exercice, ou mixed, review, boss, arcade, rush, tower, drill.</param>
/// <param name="TenseId">Optionnel : limite la conjugaison à un seul temps. Obligatoire pour drill.</param>
/// <param name="Audio">L'appareil peut lire de l'anglais : le mélange peut contenir de l'écoute.</param>
public sealed record StartQuizRequest(string Mode, string Rank, string? TenseId, bool Audio = false);

/// <param name="Answers">Une réponse, deux pour les verbes irréguliers (prétérit, participe), quatre pour les paires.</param>
public sealed record AnswerRequest(int Index, List<string> Answers, bool TimedOut = false);

public sealed record GateDto(
    string Rank, string Label, string GateName, bool Unlocked, int Questions, int Seconds, int Xp, int Gold, int VerbCount,
    string BossName, int BossHp, int BossLevel, bool BossAvailable, bool BossDefeated, IReadOnlyList<GateTenseDto> Tenses);
public sealed record GateTenseDto(string Id, string Name, string LocalName);

public sealed record QuizStateDto(
    Guid SessionId, string Mode, string Rank, string GateName, int Hp, int MaxHp, int Total, int BossHp, int BossMaxHp,
    string? BossName, int Hints, int Potions, bool DoubleXp, string? TenseId, int Answered, int Combo, QuestionDto Question,
    bool Endless, int SecondsLeft, int Best, int Score, DrillDto? Drill = null);

/// <param name="Scene">Mime : l'action animée à montrer.</param>
public sealed record QuestionDto(
    int Index, string Type, string Input, string Prompt, string Instruction, string? TenseName, string? TenseLocalName,
    string? Form, string? Subject, string? Formula, IReadOnlyList<string> Choices, int Seconds, int Mastery, string? Speech,
    IReadOnlyList<string> Left, bool Golden, string? Scene);

public sealed record AnswerResultDto(
    bool Correct, string? Note, IReadOnlyList<string> Expected, string Verb, string Meaning, string Example, TenseExampleDto? TenseExample, ExplanationDto? Explanation,
    int XpGained, int Combo, bool Critical, int Damage, int Hp, int BossHp, int Mastery,
    IReadOnlyList<GameEventDto> Events, QuestionDto? Next, QuizResultDto? Result, DrillDto? Drill = null);

/// <summary>Phrase d'exemple découpée pour mettre le groupe verbal en valeur.</summary>
public sealed record TenseExampleDto(string Before, string Verb, string After, string Tense, string TenseFr);

/// <param name="Mistake">Ce qui cloche dans la réponse donnée, quand on sait le dire.</param>
/// <param name="Rules">Les règles à retenir.</param>
public sealed record ExplanationDto(string? Mistake, IReadOnlyList<string> Rules);

/// <param name="Type">shadow, level-up, rank-up, achievement, quest, contract ou drill.</param>
public sealed record GameEventDto(string Type, string Title, string Detail, string? Rank = null, int Value = 0);

public sealed record QuizResultDto(
    bool Success, int Answered, int CorrectCount, int XpTotal, int XpBonus, int Gold, string? LootName, int BestCombo,
    IReadOnlyList<MistakeDto> Mistakes, IReadOnlyList<string> Chests, bool Record);
public sealed record RetreatDto(QuizResultDto Result, IReadOnlyList<GameEventDto> Events);
public sealed record MistakeDto(string Prompt, string Given, string Expected);

public sealed record HintDto(string Text, IReadOnlyList<string> RemovedChoices, int HintsLeft);
public sealed record PotionDto(int Hp, int PotionsLeft);
