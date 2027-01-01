using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Domain.Entities;
using Microsoft.IdentityModel.Tokens;

namespace EnglishLeveling.Infrastructure.Security;

public sealed class JwtOptions
{
    public string Issuer { get; init; } = "english-leveling";
    public string Audience { get; init; } = "english-leveling";
    public string Key { get; init; } = "";
    public int AccessMinutes { get; init; } = 15;
    public int RefreshDays { get; init; } = 30;

    public SymmetricSecurityKey SigningKey => Encoding.UTF8.GetByteCount(Key) >= 32
        ? new(Encoding.UTF8.GetBytes(Key))
        : throw new InvalidOperationException("Jwt:Key doit faire au moins 32 caractères.");
}

public sealed class JwtTokenService(JwtOptions options, TimeProvider clock) : ITokenService
{
    public string CreateAccessToken(User user)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(options.Issuer, options.Audience,
            [new Claim("sub", user.Id.ToString()), new Claim("email", user.Email)], now, now.AddMinutes(options.AccessMinutes),
            new SigningCredentials(options.SigningKey, SecurityAlgorithms.HmacSha256)));
    }

    public (string Token, string Hash, DateTimeOffset ExpiresAt) CreateRefreshToken()
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        return (token, HashOf(token), clock.GetUtcNow().AddDays(options.RefreshDays));
    }

    public string HashOf(string refreshToken) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken)));
}
