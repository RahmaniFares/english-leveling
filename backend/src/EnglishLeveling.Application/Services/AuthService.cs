using EnglishLeveling.Application.Dtos.Auth;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

public sealed class AuthService(
    IUserRepository users, IRefreshTokenRepository refreshTokens, IUnitOfWork work,
    IPasswordHasher hasher, ITokenService tokens, ICurrentUser current, TimeProvider clock) : IAuthService
{
    /// <summary>Un jeton déjà échangé reste accepté un instant : deux onglets, ou une réponse perdue en route sur le téléphone.</summary>
    private static readonly TimeSpan Grace = TimeSpan.FromMinutes(1);
    private static string? _decoy;

    public async Task<TokensDto> RegisterAsync(RegisterRequest request, CancellationToken ct)
    {
        var user = new User { Email = EmailOf(request.Email), PasswordHash = hasher.Hash(request.Password), CreatedAt = clock.GetUtcNow() };
        if (!await users.TryAddAsync(user, ct))
            throw new ConflictException(T("Cette adresse a déjà un compte. Connecte-toi.", "This address already has an account. Log in instead."));
        return await IssueAsync(user, ct);
    }

    public async Task<TokensDto> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var user = await users.FindByEmailAsync(EmailOf(request.Email), ct);
        // Même temps de calcul que le compte existe ou non, pour ne pas révéler les adresses connues.
        var valid = hasher.Verify(request.Password, user?.PasswordHash ?? (_decoy ??= hasher.Hash("decoy")));
        if (user is null || !valid) throw new UnauthorizedException(T("Email ou mot de passe incorrect.", "Wrong email or password."));
        await refreshTokens.DeleteExpiredAsync(user.Id, clock.GetUtcNow(), ct);
        return await IssueAsync(user, ct);
    }

    public async Task<TokensDto> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var known = await refreshTokens.FindAsync(tokens.HashOf(refreshToken), ct);
        if (known is null || known.ExpiresAt <= now) throw Expired();
        if (known.RevokedAt is { } revoked && now - revoked > Grace)
        {
            // Un vieux jeton rejoué a peut-être été volé : tous les appareils doivent se reconnecter.
            await refreshTokens.RevokeAllAsync(known.UserId, now - Grace - TimeSpan.FromSeconds(1), ct);
            throw Expired();
        }
        known.RevokedAt ??= now;
        return await IssueAsync(await users.FindAsync(known.UserId, ct) ?? throw Expired(), ct);
    }

    public async Task LogoutAsync(string refreshToken, CancellationToken ct)
    {
        var known = await refreshTokens.FindAsync(tokens.HashOf(refreshToken), ct);
        if (known is null || known.UserId != current.Id) return;
        // Hors du délai de grâce : une déconnexion est immédiate.
        known.RevokedAt = clock.GetUtcNow() - Grace - TimeSpan.FromSeconds(1);
        await work.SaveChangesAsync(ct);
    }

    public async Task<UserDto> GetMeAsync(CancellationToken ct)
    {
        var user = await MeAsync(ct);
        return new UserDto(user.Id, user.Email);
    }

    public async Task<TokensDto> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await MeAsync(ct);
        // 409 et non 401 : la connexion reste valable, seul l'ancien mot de passe est faux.
        if (!hasher.Verify(request.CurrentPassword, user.PasswordHash)) throw new ConflictException(T("Mot de passe actuel incorrect.", "Your current password is wrong."));
        user.PasswordHash = hasher.Hash(request.NewPassword);
        await refreshTokens.RevokeAllAsync(user.Id, clock.GetUtcNow() - Grace - TimeSpan.FromSeconds(1), ct);
        return await IssueAsync(user, ct);
    }

    private async Task<User> MeAsync(CancellationToken ct) => await users.FindAsync(current.Id, ct) ?? throw Expired();

    private async Task<TokensDto> IssueAsync(User user, CancellationToken ct)
    {
        var (token, hash, expiresAt) = tokens.CreateRefreshToken();
        refreshTokens.Add(new RefreshToken { UserId = user.Id, TokenHash = hash, CreatedAt = clock.GetUtcNow(), ExpiresAt = expiresAt });
        await work.SaveChangesAsync(ct);
        return new TokensDto(tokens.CreateAccessToken(user), token);
    }

    private static UnauthorizedException Expired() => new(T("Ta session a expiré : reconnecte-toi.", "Your session has expired: log in again."));
    private static string EmailOf(string typed) => typed.Trim().ToLowerInvariant();
}
