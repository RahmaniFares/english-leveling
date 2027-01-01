using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Infrastructure.Persistence;
using EnglishLeveling.Infrastructure.Repositories;
using EnglishLeveling.Infrastructure.Security;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishLeveling.Infrastructure;

public static class DependencyInjection
{
    /// <param name="database">Adresse Postgres. Sans elle, la progression reste dans player.json et il n'y a pas de compte.</param>
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string dataPath, string? database, JwtOptions jwt)
    {
        services.AddSingleton(new JsonStoreOptions(dataPath));
        services.AddSingleton<JsonStore>();
        services.AddSingleton<IGameDataRepository, JsonGameDataRepository>();
        services.AddSingleton<IQuizSessionRepository, InMemoryQuizSessionRepository>();
        services.AddSingleton<ITrainingSessionRepository, InMemoryTrainingSessionRepository>();
        if (database is null)
        {
            services.AddSingleton<IPlayerRepository, JsonPlayerRepository>();
            return services;
        }

        var connection = PostgresUrl.ToConnectionString(database);
        services.AddDbContext<AppDbContext>(o => AppDbContext.Configure(o, connection));
        services.AddScoped<IUnitOfWork>(p => p.GetRequiredService<AppDbContext>());
        services.AddScoped<IPlayerRepository, DbPlayerRepository>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<DatabaseSetup>();
        services.AddSingleton(jwt);
        services.AddSingleton<ITokenService, JwtTokenService>();
        services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
        return services;
    }
}
