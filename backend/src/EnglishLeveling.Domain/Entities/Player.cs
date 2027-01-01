namespace EnglishLeveling.Domain.Entities;

/// <summary>Sauvegarde du joueur, écrite telle quelle dans player.json.</summary>
public sealed class Player
{
    public string Name { get; set; } = "";
    public int Level { get; set; } = 1;
    public int Xp { get; set; }
    public int TotalXp { get; set; }
    public string Rank { get; set; } = "E";
    public string Title { get; set; } = "";
    public int Gold { get; set; }
    public int StatPoints { get; set; }
    public Dictionary<string, int> Stats { get; set; } = StatNames.All.ToDictionary(s => s, _ => 0);
    public Dictionary<string, int> Inventory { get; set; } = [];
    public bool DoubleXpArmed { get; set; }
    public int Streak { get; set; }
    public int BestStreak { get; set; }
    public DateOnly? LastQuestDay { get; set; }
    public DailyProgress Daily { get; set; } = new();
    public string? Notice { get; set; }
    public Dictionary<string, int> Counters { get; set; } = [];
    public Dictionary<string, VerbMastery> Mastery { get; set; } = [];
    public Dictionary<string, DateOnly> Achievements { get; set; } = [];
    public HashSet<string> DefeatedBosses { get; set; } = [];
    /// <summary>Résultats par unité de cours.</summary>
    public Dictionary<string, TrainingRecord> Training { get; set; } = [];
    /// <summary>Questions ratées à revoir, de la plus ancienne à la plus récente.</summary>
    public List<string> TrainingMistakes { get; set; } = [];
    /// <summary>Mots des cours déjà rencontrés, avec leur prochaine révision.</summary>
    public Dictionary<string, Recall> Words { get; set; } = [];
    /// <summary>Réussite par exercice (« en-fr », « dictation »...) et par temps (« past-simple »...).</summary>
    public Dictionary<string, SkillRecord> Skills { get; set; } = [];
    /// <summary>Entraînement complet de chaque temps (« past-simple »...).</summary>
    public Dictionary<string, DrillRecord> Drills { get; set; } = [];
    /// <summary>Rang conseillé par le test de niveau.</summary>
    public string? Placement { get; set; }
    public List<SimulationScore> Simulations { get; set; } = [];
    public SortedDictionary<string, int> XpHistory { get; set; } = [];
    /// <summary>Coffres à ouvrir. Trois sont offerts, aux nouveaux joueurs comme aux anciens.</summary>
    public Dictionary<string, int> Chests { get; set; } = new() { [Entities.Chests.Common] = 2, [Entities.Chests.Rare] = 1 };
    /// <summary>Cartes obtenues, avec leur prochaine révision.</summary>
    public Dictionary<string, Recall> Cards { get; set; } = [];
    /// <summary>Cadeaux quotidiens déjà reçus : le calendrier avance d'une case par visite, sans jamais revenir en arrière.</summary>
    public int GiftsClaimed { get; set; }
    public DateOnly? LastGiftOn { get; set; }
    /// <summary>Lundi de la semaine en cours, et paliers déjà récompensés.</summary>
    public DateOnly? WeekOf { get; set; }
    public HashSet<int> WeekClaimed { get; set; } = [];

    public int Shadows => Mastery.Values.Count(m => m.ExtractedOn is not null);
    public int Stat(string name) => Stats.GetValueOrDefault(name);
    public int Count(string counter) => Counters.GetValueOrDefault(counter);
    public void Increment(string counter) => Counters[counter] = Count(counter) + 1;

    public void Practice(string skill, bool correct)
    {
        if (!Skills.TryGetValue(skill, out var record)) Skills[skill] = record = new SkillRecord();
        if (correct) record.Correct++;
        else record.Wrong++;
    }
}

public sealed class TrainingRecord
{
    public int Best { get; set; }
    public int Attempts { get; set; }
    public DateOnly LastOn { get; set; }
}

public sealed class DailyProgress
{
    public DateOnly Date { get; set; }
    public Dictionary<string, int> Progress { get; set; } = [];
    public bool Completed { get; set; }
    /// <summary>Compteurs du jour pour les contrats.</summary>
    public Dictionary<string, int> Stats { get; set; } = [];
    public HashSet<string> Contracts { get; set; } = [];
}

public sealed class SkillRecord
{
    public int Correct { get; set; }
    public int Wrong { get; set; }
}

/// <summary>
/// Phrases réussies et phrases à refaire pour un temps, par verbe. Chaque nombre additionne les formes concernées :
/// 1 affirmation, 2 négation, 4 question, 8 affirmation avec he / she (présent simple).
/// En français, au présent : 8 affirmation avec nous / vous, 16 avec ils / elles.
/// </summary>
public sealed class DrillRecord
{
    public Dictionary<string, int> Done { get; set; } = [];
    public Dictionary<string, int> Missed { get; set; } = [];
}

/// <summary>Résultat d'une simulation du TOEIC, en pourcentages.</summary>
public sealed record SimulationScore(DateOnly Date, int Listening, int Reading);

/// <summary>
/// Mémoire d'un verbe ou d'un mot. Réussi le jour prévu, il revient de plus en plus tard ; raté, il revient tout de suite.
/// </summary>
public class Recall
{
    public const int Max = 5;
    private const int LongestInterval = 60;

    public int Score { get; set; }
    /// <summary>Jours avant la prochaine révision, 0 après une erreur.</summary>
    public int Interval { get; set; }
    public DateOnly? DueOn { get; set; }

    /// <summary>Sans date (sauvegarde d'avant la révision espacée), il est à revoir tant qu'il n'est pas maîtrisé.</summary>
    public bool IsDue(DateOnly today) => DueOn is { } day ? day <= today : Score < Max;

    public void Remember(DateOnly today)
    {
        // Répéter le même jour fait monter la maîtrise, mais ne prouve pas qu'on s'en souviendra : la date ne bouge pas.
        if (IsDue(today))
        {
            Interval = DueOn is null ? Math.Max(1, Score) : Interval == 0 ? 1 : Math.Min(LongestInterval, Interval * 2);
            DueOn = today.AddDays(Interval);
        }
        Score = Math.Min(Max, Score + 1);
    }

    public void Forget(DateOnly today)
    {
        Interval = 0;
        DueOn = today;
        Score = Math.Max(0, Score - 1);
    }
}

public sealed class VerbMastery : Recall
{
    public int Correct { get; set; }
    public int Wrong { get; set; }
    public DateOnly? ExtractedOn { get; set; }
}

public static class StatNames
{
    public const string Strength = "strength";
    public const string Vitality = "vitality";
    public const string Agility = "agility";
    public const string Intelligence = "intelligence";
    public const string Perception = "perception";
    public static readonly string[] All = [Strength, Vitality, Agility, Intelligence, Perception];
}
