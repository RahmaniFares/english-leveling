using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Interfaces.Repositories;

/// <summary>Données de référence du jeu (verbes, temps, rangs, quêtes...), en lecture seule.</summary>
public interface IGameDataRepository
{
    IReadOnlyList<Verb> Verbs { get; }
    IReadOnlyList<Tense> Tenses { get; }
    IReadOnlyList<Rank> Ranks { get; }
    IReadOnlyList<Achievement> Achievements { get; }
    IReadOnlyList<Item> Items { get; }
    DailyQuest Quest { get; }
    IReadOnlyList<Course> Courses { get; }
    IReadOnlyList<Card> Cards { get; }
    IReadOnlyList<Chest> Chests { get; }
    IReadOnlyList<Contract> Contracts { get; }
}

public sealed record SavedPlayer(string Language, Player Player, DateTimeOffset SavedAt);

/// <summary>Progression du joueur, séparée pour chaque langue (voir <see cref="Learning"/>).</summary>
public interface IPlayerRepository
{
    /// <summary>
    /// Charge le joueur, applique <paramref name="action"/> puis sauvegarde, sous un verrou exclusif.
    /// Rien n'est sauvegardé si l'action lève une exception.
    /// </summary>
    Task<T> UpdateAsync<T>(Func<Player, T> action, CancellationToken ct = default);

    /// <summary>Progression du joueur dans chaque langue commencée.</summary>
    Task<IReadOnlyList<SavedPlayer>> GetAllAsync(CancellationToken ct = default);

    /// <summary>Archive la sauvegarde actuelle et repart de zéro.</summary>
    Task ResetAsync(CancellationToken ct = default);
}
