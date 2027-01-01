using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Interfaces.Security;

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string hash);
}

public interface ITokenService
{
    string CreateAccessToken(User user);
    /// <summary>Jeton aléatoire à donner à l'appareil, et son empreinte à garder en base.</summary>
    (string Token, string Hash, DateTimeOffset ExpiresAt) CreateRefreshToken();
    string HashOf(string refreshToken);
}

public interface ICurrentUser
{
    Guid Id { get; }
}
