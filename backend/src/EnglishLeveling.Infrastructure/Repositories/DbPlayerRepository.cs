using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace EnglishLeveling.Infrastructure.Repositories;

/// <summary>Progression du compte connecté dans la langue en cours, en base. La ligne est verrouillée pendant l'action.</summary>
public sealed class DbPlayerRepository(AppDbContext db, ICurrentUser current, TimeProvider clock) : IPlayerRepository
{
    private const int CopiesKept = 7;
    private const string ResetLabel = "reset";

    public async Task<T> UpdateAsync<T>(Func<Player, T> action, CancellationToken ct = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var save = await LockAsync(ct);
        var player = JsonStore.Deserialize<Player>(save.Data) ?? throw new InvalidDataException("Sauvegarde vide.");
        var result = action(player);
        var after = JsonStore.Serialize(player);
        if (after != save.Data)
        {
            var today = DateOnly.FromDateTime(clock.GetLocalNow().DateTime);
            if (save.LastCopyOn != today) await CopyOfDayAsync(save, today);
            save.Data = after;
            save.UpdatedAt = clock.GetUtcNow();
            // L'action a déjà changé le combat en mémoire : l'enregistrement va au bout même si l'appareil se déconnecte.
            await db.SaveChangesAsync(CancellationToken.None);
        }
        await transaction.CommitAsync(CancellationToken.None);
        return result;
    }

    public async Task ResetAsync(CancellationToken ct = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var save = await LockAsync(ct);
        await SetCopyAsync(save, ResetLabel);
        save.Data = JsonStore.Serialize(new Player());
        save.UpdatedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
    }

    private async Task<PlayerSave> LockAsync(CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        var (id, language) = (current.Id, Learning.Current);
        if (await ReadAsync() is { } save) return save;
        // Première fois dans cette langue. « ON CONFLICT » : deux requêtes peuvent arriver ensemble.
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO app.player_saves (user_id, language, data, updated_at)
            SELECT id, {language}, {JsonStore.Serialize(new Player())}::json, {clock.GetUtcNow()} FROM app.users WHERE id = {id}
            ON CONFLICT DO NOTHING
            """, ct);
        return await ReadAsync() ?? throw new UnauthorizedException(Learning.T("Ce compte n'existe plus.", "This account no longer exists."));

        async Task<PlayerSave?> ReadAsync() => (await db.PlayerSaves
            .FromSql($"SELECT * FROM app.player_saves WHERE user_id = {id} AND language = {language} FOR UPDATE").ToListAsync(ct)).SingleOrDefault();
    }

    public async Task<IReadOnlyList<SavedPlayer>> GetAllAsync(CancellationToken ct = default)
    {
        var id = current.Id;
        var saves = await db.PlayerSaves.AsNoTracking().Where(s => s.UserId == id).ToListAsync(ct);
        return saves.Select(s => new SavedPlayer(s.Language, JsonStore.Deserialize<Player>(s.Data)!, s.UpdatedAt)).ToList();
    }

    /// <summary>Garde l'état du début de chaque journée de jeu, pendant sept jours de jeu.</summary>
    private async Task CopyOfDayAsync(PlayerSave save, DateOnly today)
    {
        var label = today.ToString("yyyy-MM-dd");
        var labels = await CopiesOf(save).Where(c => c.Label != ResetLabel).Select(c => c.Label).ToListAsync();
        if (!labels.Contains(label))
        {
            db.PlayerCopies.Add(new PlayerCopy { UserId = save.UserId, Language = save.Language, Label = label, Data = save.Data });
            var old = labels.Append(label).Order(StringComparer.Ordinal).SkipLast(CopiesKept).ToList();
            if (old.Count > 0) await CopiesOf(save).Where(c => old.Contains(c.Label)).ExecuteDeleteAsync();
        }
        save.LastCopyOn = today;
    }

    private async Task SetCopyAsync(PlayerSave save, string label)
    {
        if (await db.PlayerCopies.FindAsync(save.UserId, save.Language, label) is { } copy) copy.Data = save.Data;
        else db.PlayerCopies.Add(new PlayerCopy { UserId = save.UserId, Language = save.Language, Label = label, Data = save.Data });
    }

    private IQueryable<PlayerCopy> CopiesOf(PlayerSave save) =>
        db.PlayerCopies.Where(c => c.UserId == save.UserId && c.Language == save.Language);
}
