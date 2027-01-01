using System.Globalization;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

/// <summary>Règles de progression : XP, niveaux, quête du jour, succès, butin.</summary>
public sealed class Progression(IGameDataRepository data, TimeProvider clock, Random random)
{
    public const int StatPointsPerLevel = 3;
    private const int ContractsPerDay = 3;

    public DateOnly Today => DateOnly.FromDateTime(clock.GetLocalNow().DateTime);
    public DateTimeOffset Now => clock.GetUtcNow();
    public int SecondsLeftToday => (int)(TimeSpan.FromDays(1) - clock.GetLocalNow().TimeOfDay).TotalSeconds;

    public static int XpForNext(int level) => 100 + 60 * (level - 1);
    public static int MaxHp(Player p) => 4 + p.Stat(StatNames.Vitality) / 5;
    public static int Hints(Player p) => 1 + p.Stat(StatNames.Intelligence) / 4;
    public static double XpFactor(Player p) => 1 + 0.02 * p.Stat(StatNames.Strength);
    public static double GoldFactor(Player p) => 1 + 0.03 * p.Stat(StatNames.Perception);
    public static double LootChance(Player p) => Math.Min(0.8, 0.3 + 0.01 * p.Stat(StatNames.Perception));

    public bool ExamPassed(Player p) => p.DefeatedBosses.Contains(p.Rank);

    /// <summary>Change de jour si besoin : nouvelle quête, et série perdue si une journée a été manquée.</summary>
    public void RollDay(Player p)
    {
        var today = Today;
        if (p.Daily.Date == today) return;
        p.Daily = new DailyProgress { Date = today };
        if (p.Streak == 0 || p.LastQuestDay is not { } last) return;

        var missed = today.DayNumber - last.DayNumber - 1;
        if (missed <= 0) return;
        var shields = p.Inventory.GetValueOrDefault("shield");
        if (shields >= missed)
        {
            p.Inventory["shield"] = shields - missed;
            p.LastQuestDay = today.AddDays(-1);
            p.Notice = T($"Ta quête quotidienne n'a pas été terminée. Un Sceau de série a protégé tes {p.Streak} jours.", $"Your daily quest was not finished. A Streak Seal protected your {p.Streak} days.");
            return;
        }
        p.Notice = T($"Tu n'as pas terminé ta quête quotidienne. Pénalité : ta série de {p.Streak} jour(s) retombe à zéro.", $"You did not finish your daily quest. Penalty: your {p.Streak}-day streak drops to zero.");
        p.Streak = 0;
    }

    public void AddXp(Player p, int amount, List<GameEventDto> events)
    {
        p.Xp += amount;
        p.TotalXp += amount;
        var key = Today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        p.XpHistory[key] = p.XpHistory.GetValueOrDefault(key) + amount;
        while (p.Xp >= XpForNext(p.Level))
        {
            p.Xp -= XpForNext(p.Level);
            p.Level++;
            p.StatPoints += StatPointsPerLevel;
            GiveChest(p, Chests.Common);
            events.Add(new GameEventDto("level-up", T($"Niveau {p.Level}", $"Level {p.Level}"), T($"+{StatPointsPerLevel} points de statistiques, +1 coffre", $"+{StatPointsPerLevel} stat points, +1 chest"), p.Rank, p.Level));
        }
    }

    public void AdvanceQuest(Player p, string goalId, List<GameEventDto> events)
    {
        var quest = data.Quest;
        if (quest.Goals.Any(g => g.Id == goalId)) p.Daily.Progress[goalId] = p.Daily.Progress.GetValueOrDefault(goalId) + 1;
        if (p.Daily.Completed || quest.Goals.Any(g => p.Daily.Progress.GetValueOrDefault(g.Id) < g.Target)) return;

        p.Daily.Completed = true;
        p.Streak++;
        p.BestStreak = Math.Max(p.BestStreak, p.Streak);
        p.LastQuestDay = Today;
        p.Gold += quest.Reward.Gold;
        p.StatPoints += quest.Reward.StatPoints;
        GiveChest(p, Chests.Rare);
        var loot = quest.Reward.RandomItem ? DropItem(p) : null;
        events.Add(new GameEventDto("quest", T("Quête quotidienne accomplie", "Daily quest complete"),
            T($"+{quest.Reward.Xp} XP, +{quest.Reward.Gold} or, +{quest.Reward.StatPoints} points, +1 coffre de mana",
                $"+{quest.Reward.Xp} XP, +{quest.Reward.Gold} gold, +{quest.Reward.StatPoints} points, +1 mana chest") + (loot is null ? "" : $", {loot.Name}"),
            null, p.Streak));
        AddXp(p, quest.Reward.Xp, events);
    }

    public static void GiveChest(Player p, string chest) => p.Chests[chest] = p.Chests.GetValueOrDefault(chest) + 1;

    /// <summary>Trois contrats par jour, les mêmes toute la journée.</summary>
    public List<Contract> TodayContracts()
    {
        var all = data.Contracts.ToArray();
        new Random(Today.DayNumber).Shuffle(all);
        // Jamais deux contrats sur la même épreuve (course 12 et course 20).
        return all.DistinctBy(c => c.Metric).Take(ContractsPerDay).ToList();
    }

    /// <summary>Fait avancer un compteur du jour ; <paramref name="best"/> garde le meilleur score au lieu d'additionner.</summary>
    public void Track(Player p, string metric, List<GameEventDto> events, int amount = 1, bool best = false)
    {
        var before = p.Daily.Stats.GetValueOrDefault(metric);
        p.Daily.Stats[metric] = best ? Math.Max(before, amount) : before + amount;
        foreach (var c in TodayContracts().Where(c => c.Metric == metric && p.Daily.Stats[metric] >= c.Target && p.Daily.Contracts.Add(c.Id)))
        {
            GiveChest(p, c.Chest);
            p.Increment("contracts");
            events.Add(new GameEventDto("contract", c.Name, $"+1 {data.Chests.First(x => x.Id == c.Chest).Name}"));
        }
    }

    public Item DropItem(Player p)
    {
        var roll = random.Next(data.Items.Sum(i => i.LootWeight));
        var item = data.Items.First(i => (roll -= i.LootWeight) < 0);
        p.Inventory[item.Id] = p.Inventory.GetValueOrDefault(item.Id) + 1;
        return item;
    }

    public static int Metric(Player p, string metric) => metric switch
    {
        "shadows" => p.Shadows,
        "level" => p.Level,
        "bestStreak" => p.BestStreak,
        "bosses" => p.DefeatedBosses.Count,
        "cards" => p.Cards.Count,
        _ => p.Count(metric)
    };

    public void CheckAchievements(Player p, List<GameEventDto> events)
    {
        foreach (var a in data.Achievements.Where(a => !p.Achievements.ContainsKey(a.Id) && Metric(p, a.Metric) >= a.Threshold))
        {
            p.Achievements[a.Id] = Today;
            p.Gold += a.Gold;
            if (p.Title.Length == 0) p.Title = a.Title;
            events.Add(new GameEventDto("achievement", a.Name, T($"Titre « {a.Title} », +{a.Gold} or", $"Title “{a.Title}”, +{a.Gold} gold")));
        }
    }
}
