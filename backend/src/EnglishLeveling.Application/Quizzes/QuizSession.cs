using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Quizzes;

public static class QuizModes
{
    public const string EnFr = "en-fr";
    public const string FrEn = "fr-en";
    public const string Mixed = "mixed";
    public const string Conjugation = "conjugation";
    public const string Irregular = "irregular";
    public const string Dictation = "dictation";
    public const string Review = "review";
    public const string Boss = "boss";
    /// <summary>Exercices rapides : vrai ou faux, écoute, paires, lettres mêlées, phrase à remettre en ordre, temps à reconnaître, phrase correcte.</summary>
    public const string Truth = "truth";
    public const string Listen = "listen";
    public const string Pairs = "pairs";
    public const string Letters = "letters";
    public const string Order = "order";
    public const string Tense = "tense";
    public const string Proof = "proof";
    /// <summary>Une action animée, sans texte : retrouver le verbe. Réservé aux verbes qui ont une scène.</summary>
    public const string Mime = "mime";
    /// <summary>Donjon surprise : tous les exercices mélangés.</summary>
    public const string Arcade = "arcade";
    /// <summary>Course contre la montre.</summary>
    public const string Rush = "rush";
    /// <summary>Tour infinie, de plus en plus dure.</summary>
    public const string Tower = "tower";
    /// <summary>Entraînement complet d'un seul temps, sans chrono ni points de vie : toutes les phrases doivent être écrites.</summary>
    public const string Drill = "drill";
    public static readonly string[] Exercises = [EnFr, FrEn, Conjugation, Irregular, Dictation, Truth, Listen, Pairs, Letters, Order, Tense, Proof];
    public static readonly string[] All = [.. Exercises, Mime, Mixed, Review, Boss, Arcade, Rush, Tower, Drill];
}

public static class InputKinds
{
    public const string Choice = "choice";
    public const string Text = "text";
    public const string Forms = "forms";
    public const string Order = "order";
    public const string Letters = "letters";
    public const string Pairs = "pairs";
}

/// <summary>Combat en cours. Reste côté serveur : le client ne reçoit pas la réponse à l'avance (sauf le mime, qui doit savoir quelle scène jouer).</summary>
public sealed class QuizSession
{
    public Guid Id { get; } = Guid.NewGuid();
    public required string Mode { get; init; }
    public required Rank Rank { get; init; }
    public string? TenseId { get; init; }
    public required int Total { get; init; }
    public required int MaxHp { get; init; }
    public bool DoubleXp { get; init; }
    public int BossHp { get; set; }
    public int Hp { get; set; }
    public int Hints { get; set; }
    public int Combo { get; set; }
    public int BestCombo { get; set; }
    public int Answered { get; set; }
    public int CorrectCount { get; set; }
    public int XpTotal { get; set; }
    public List<Verb> Used { get; } = [];
    public List<(string Prompt, string Given, string Expected)> Mistakes { get; } = [];
    public required Question Current { get; set; }
    /// <summary>L'appareil a une voix anglaise : l'écoute peut faire partie du mélange.</summary>
    public bool Audio { get; init; }
    /// <summary>Fin de la course contre la montre.</summary>
    public DateTimeOffset? EndsAt { get; init; }
    /// <summary>Coffres gagnés pendant ce combat.</summary>
    public List<string> Chests { get; } = [];
    public bool IsDrill => Mode == QuizModes.Drill;
    public bool IsBoss => Mode == QuizModes.Boss;
    /// <summary>Sans nombre de questions fixé : on joue pour le score.</summary>
    public bool IsEndless => Mode is QuizModes.Rush or QuizModes.Tower;
}

/// <param name="Accepted">Réponses acceptées, par champ ; la première de chaque liste est la forme affichée.</param>
public sealed record Question(
    int Index, string Type, string Input, Verb Verb, string Prompt, string Instruction, List<List<string>> Accepted,
    List<string> Choices, int Seconds, Tense? Tense = null, string? Subject = null, string? Form = null, string? Formula = null)
{
    /// <summary>Phrase à lire à voix haute (dictée).</summary>
    public string? Speech { get; init; }
    /// <summary>Paires : les verbes à gauche, dans l'ordre des réponses attendues.</summary>
    public IReadOnlyList<Verb> Group { get; init; } = [];
    /// <summary>Entraînement d'un temps : la phrase que cette question fait travailler.</summary>
    public DrillCase? Case { get; init; }
    /// <summary>Question dorée : XP triplée.</summary>
    public bool Golden { get; init; }
}
