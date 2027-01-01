using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace EnglishLeveling.Infrastructure.Persistence;

/// <summary>Met les tables à jour puis, dans une base sans compte, crée le premier avec la progression de player.json.</summary>
public sealed class DatabaseSetup(AppDbContext db, JsonStore store, IPasswordHasher hasher, TimeProvider clock, ILogger<DatabaseSetup> logger)
{
    public async Task RunAsync(string? email, string? password, CancellationToken ct = default)
    {
        await db.Database.MigrateAsync(ct);
        if (await db.Users.AnyAsync(ct)) return;
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
        {
            logger.LogInformation("La base ne contient aucun compte : le premier se crée depuis l'écran de connexion.");
            return;
        }

        var user = new User { Email = email.Trim().ToLowerInvariant(), PasswordHash = hasher.Hash(password), CreatedAt = clock.GetUtcNow() };
        var file = store.PathOf("save/player.json");
        var found = File.Exists(file);
        db.Users.Add(user);
        db.PlayerSaves.Add(new PlayerSave { UserId = user.Id, Language = Learning.English, Data = found ? await ReadAsync(file, ct) : JsonStore.Serialize(new Player()), UpdatedAt = clock.GetUtcNow() });
        foreach (var copy in Directory.Exists(store.PathOf("save/copies")) ? Directory.GetFiles(store.PathOf("save/copies"), "player-*.json") : [])
            db.PlayerCopies.Add(new PlayerCopy { UserId = user.Id, Language = Learning.English, Label = Path.GetFileNameWithoutExtension(copy)["player-".Length..], Data = await ReadAsync(copy, ct) });
        // Un seul enregistrement : le compte et sa progression arrivent ensemble, ou pas du tout.
        await db.SaveChangesAsync(ct);
        logger.LogInformation(found ? "Compte créé, progression de player.json transférée." : "Compte créé, sans progression : player.json est absent.");
    }

    private static async Task<string> ReadAsync(string path, CancellationToken ct)
    {
        var json = await File.ReadAllTextAsync(path, ct);
        _ = JsonStore.Deserialize<Player>(json) ?? throw new InvalidDataException($"{path} est vide.");
        return json;
    }
}
