namespace EnglishLeveling.Application.Dtos.Players;

public sealed record AwakenRequest(string Name);
public sealed record SpendStatRequest(string Stat, int Count = 1);
public sealed record EquipTitleRequest(string Title);

public sealed record PlayerDto(
    string Name, int Level, int Xp, int XpNext, int TotalXp, string Rank, string Title, IReadOnlyList<string> Titles,
    int Gold, int StatPoints, IReadOnlyDictionary<string, int> Stats, IReadOnlyDictionary<string, int> Inventory,
    bool DoubleXpArmed, int Streak, int BestStreak, int MaxHp, int Hints, string? Notice, QuestDto Quest,
    int Correct, int Wrong, int GatesCleared, int BossesDefeated, int BestCombo, int Shadows, int TotalVerbs, int DueVerbs, int DueWords,
    ExamDto Exam, int Chests, bool GiftReady, IReadOnlyList<DayXpDto> Week, IReadOnlyList<SkillDto> Skills, IReadOnlyList<AchievementDto> Achievements);

public sealed record QuestDto(
    string Name, IReadOnlyList<GoalDto> Goals, bool Completed, int SecondsLeft, int RewardXp, int RewardGold, int RewardStatPoints);
public sealed record GoalDto(string Id, string Name, int Progress, int Target);
public sealed record ExamDto(string Rank, string BossName, int RequiredLevel, bool Available, string? NextRank, bool Passed);
/// <param name="TenseId">Null pour un type d'exercice.</param>
public sealed record SkillDto(string Id, string? TenseId, string Name, int Correct, int Total);
public sealed record DayXpDto(string Date, int Xp);
public sealed record AchievementDto(
    string Id, string Name, string Description, string Title, int Gold, int Progress, int Threshold, bool Unlocked);

/// <param name="Started">Faux tant que le joueur n'a pas choisi son nom dans cette langue.</param>
public sealed record LanguageDto(string Id, bool Started, string Name, int Level, string Rank, int TotalXp, int Streak, DateTimeOffset? LastPlayed);
