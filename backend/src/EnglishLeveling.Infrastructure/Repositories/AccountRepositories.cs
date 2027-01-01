using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace EnglishLeveling.Infrastructure.Repositories;

public sealed class UserRepository(AppDbContext db) : IUserRepository
{
    public Task<User?> FindAsync(Guid id, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.Id == id, ct);
    public Task<User?> FindByEmailAsync(string email, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.Email == email, ct);
}

public sealed class RefreshTokenRepository(AppDbContext db) : IRefreshTokenRepository
{
    public void Add(RefreshToken token) => db.RefreshTokens.Add(token);

    public Task<RefreshToken?> FindAsync(string tokenHash, CancellationToken ct) =>
        db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == tokenHash, ct);

    public Task RevokeAllAsync(Guid userId, DateTimeOffset now, CancellationToken ct) => db.RefreshTokens
        .Where(t => t.UserId == userId && (t.RevokedAt == null || t.RevokedAt > now))
        .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);

    public Task DeleteExpiredAsync(Guid userId, DateTimeOffset now, CancellationToken ct) =>
        db.RefreshTokens.Where(t => t.UserId == userId && t.ExpiresAt < now).ExecuteDeleteAsync(ct);
}
