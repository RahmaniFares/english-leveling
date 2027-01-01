using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Interfaces.Repositories;

public interface IUserRepository
{
    /// <summary>Faux si l'adresse est déjà prise, même par une inscription simultanée.</summary>
    Task<bool> TryAddAsync(User user, CancellationToken ct);
    Task<User?> FindAsync(Guid id, CancellationToken ct);
    Task<User?> FindByEmailAsync(string email, CancellationToken ct);
}

public interface IRefreshTokenRepository
{
    void Add(RefreshToken token);
    Task<RefreshToken?> FindAsync(string tokenHash, CancellationToken ct);
    Task RevokeAllAsync(Guid userId, DateTimeOffset now, CancellationToken ct);
    Task DeleteExpiredAsync(Guid userId, DateTimeOffset now, CancellationToken ct);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
