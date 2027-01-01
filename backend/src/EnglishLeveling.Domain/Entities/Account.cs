namespace EnglishLeveling.Domain.Entities;

public sealed class User
{
    public Guid Id { get; init; } = Guid.NewGuid();
    /// <summary>Toujours en minuscules.</summary>
    public required string Email { get; init; }
    public required string PasswordHash { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
}

public sealed class RefreshToken
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid UserId { get; init; }
    /// <summary>Seule l'empreinte est gardée : une fuite de la base ne donne accès à aucun compte.</summary>
    public required string TokenHash { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset ExpiresAt { get; init; }
    public DateTimeOffset? RevokedAt { get; set; }
}

/// <summary>Progression d'un compte dans une langue : le même contenu que player.json.</summary>
public sealed class PlayerSave
{
    public Guid UserId { get; init; }
    public required string Language { get; init; }
    public required string Data { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public DateOnly? LastCopyOn { get; set; }
}

/// <summary>Copie de secours : une par jour de jeu (« 2027-01-01 »), et celle d'avant une remise à zéro (« reset »).</summary>
public sealed class PlayerCopy
{
    public Guid UserId { get; init; }
    public required string Language { get; init; }
    public required string Label { get; init; }
    public required string Data { get; set; }
}
