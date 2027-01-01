using System.Threading.RateLimiting;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Infrastructure.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;

namespace EnglishLeveling.Api.Extensions;

public static class AuthExtensions
{
    public const string LoginLimit = "login";

    public static void AddAccounts(this IServiceCollection services, JwtOptions jwt)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddAuthorization();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
        {
            o.MapInboundClaims = false;
            o.TokenValidationParameters = new TokenValidationParameters
            {
                ValidIssuer = jwt.Issuer, ValidAudience = jwt.Audience, IssuerSigningKey = jwt.SigningKey,
                ClockSkew = TimeSpan.FromSeconds(30)
            };
        });
        services.AddRateLimiter(o =>
        {
            // Limite commune à tous : derrière l'hébergeur, l'adresse du visiteur peut être falsifiée.
            o.AddFixedWindowLimiter(LoginLimit, l => (l.PermitLimit, l.Window, l.QueueLimit) = (10, TimeSpan.FromMinutes(1), 0));
            o.OnRejected = async (c, _) => await Results
                .Problem(statusCode: StatusCodes.Status429TooManyRequests, title: "Trop d'essais. Attends une minute.").ExecuteAsync(c.HttpContext);
        });
    }

    private sealed class CurrentUser(IHttpContextAccessor http) : ICurrentUser
    {
        public Guid Id => Guid.TryParse(http.HttpContext?.User.FindFirst("sub")?.Value, out var id)
            ? id : throw new UnauthorizedException("Connecte-toi pour continuer.");
    }
}
