using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Security;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace EnglishLeveling.Infrastructure.Repositories;

/// <summary>Progression du compte connecté, en base. La ligne est verrouillée pendant l'action.</summary>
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
        await SetCopyAsync(save.UserId, ResetLabel, save.Data);
        save.Data = JsonStore.Serialize(new Player());
        save.UpdatedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
    }

    private async Task<PlayerSave> LockAsync(CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        var id = current.Id;
        var rows = await db.PlayerSaves.FromSql($"SELECT * FROM app.player_saves WHERE user_id = {id} FOR UPDATE").ToListAsync(ct);
        return rows.SingleOrDefault() ?? throw new UnauthorizedException("Ce compte n'existe plus.");
    }

    /// <summary>Garde l'état du début de chaque journée de jeu, pendant sept jours de jeu.</summary>
    private async Task CopyOfDayAsync(PlayerSave save, DateOnly today)
    {
        var label = today.ToString("yyyy-MM-dd");
        var labels = await db.PlayerCopies.Where(c => c.UserId == save.UserId && c.Label != ResetLabel).Select(c => c.Label).ToListAsync();
        if (!labels.Contains(label))
        {
            db.PlayerCopies.Add(new PlayerCopy { UserId = save.UserId, Label = label, Data = save.Data });
            var old = labels.Append(label).Order(StringComparer.Ordinal).SkipLast(CopiesKept).ToList();
            if (old.Count > 0) await db.PlayerCopies.Where(c => c.UserId == save.UserId && old.Contains(c.Label)).ExecuteDeleteAsync();
        }
        save.LastCopyOn = today;
    }

    private async Task SetCopyAsync(Guid userId, string label, string data)
    {
        if (await db.PlayerCopies.FindAsync(userId, label) is { } copy) copy.Data = data;
        else db.PlayerCopies.Add(new PlayerCopy { UserId = userId, Label = label, Data = data });
    }
}
