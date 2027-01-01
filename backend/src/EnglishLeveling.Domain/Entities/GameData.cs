namespace EnglishLeveling.Domain.Entities;

public sealed record Tense(
    string Id, string Rank, string Name, string LocalName, bool Continuous,
    string Formula, string Usage, string Example, string ExampleMeaning, string Tip);

public sealed record Rank(
    string Id, string Label, string GateName, int ExamLevel, int Xp, int Gold, int Questions, int Seconds,
    double ChoiceRatio, bool ShowFormula, List<string> Forms, string BossName, int BossHp, string Soldier);

public sealed record QuestGoal(string Id, string Name, int Target);

public sealed record QuestReward(int Xp, int Gold, int StatPoints, bool RandomItem);

public sealed record DailyQuest(string Name, QuestReward Reward, List<QuestGoal> Goals);

public sealed record Achievement(
    string Id, string Name, string Description, string Metric, int Threshold, string Title, int Gold);

public sealed record Item(string Id, string Name, string Description, int Price, string Icon, int LootWeight);
