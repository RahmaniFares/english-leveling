using System.Text.Json;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;

namespace EnglishLeveling.Infrastructure.Repositories;

public sealed class JsonPlayerRepository(JsonStore store, TimeProvider clock) : IPlayerRepository
{
    private const string FileName = "save/player.json";
    private const string CopyFolder = "save/copies";
    private const int CopiesKept = 7;
    private readonly SemaphoreSlim _lock = new(1, 1);

    public async Task<T> UpdateAsync<T>(Func<Player, T> action, CancellationToken ct = default)
    {
        await _lock.WaitAsync(ct);
        try
        {
            var (player, before) = await LoadAsync(ct);
            var result = action(player);
            var after = JsonStore.Serialize(player);
            if (after != before)
            {
                if (before is not null) Backup(before);
                await store.WriteAsync(FileName, after);
            }
            return result;
        }
        finally
        {
            _lock.Release();
        }
    }

    /// <summary>Une sauvegarde illisible est mise de côté, et la copie valable la plus récente prend sa place.</summary>
    private async Task<(Player Player, string? Json)> LoadAsync(CancellationToken ct)
    {
        var path = store.PathOf(FileName);
        if (!File.Exists(path)) return (new Player(), null);
        var json = await File.ReadAllTextAsync(path, ct);
        if (TryRead(json) is { } player) return (player, json);

        foreach (var copy in Copies().Reverse())
        {
            if (TryRead(await File.ReadAllTextAsync(copy, ct)) is not { } saved) continue;
            File.Copy(path, store.PathOf("save/player.damaged.json"), overwrite: true);
            saved.Notice = "Ta sauvegarde était illisible : le Système a restauré la copie la plus récente.";
            return (saved, null);
        }
        throw new InvalidDataException($"{path} est illisible et aucune copie n'est disponible.");
    }

    private static Player? TryRead(string json)
    {
        try
        {
            return JsonStore.Deserialize<Player>(json);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>Garde l'état du début de chaque journée de jeu, pendant sept jours de jeu.</summary>
    private void Backup(string json)
    {
        var folder = Directory.CreateDirectory(store.PathOf(CopyFolder)).FullName;
        var today = Path.Combine(folder, $"player-{clock.GetLocalNow():yyyy-MM-dd}.json");
        if (File.Exists(today)) return;
        File.WriteAllText(today, json);
        foreach (var old in Copies().SkipLast(CopiesKept)) File.Delete(old);
    }

    private IEnumerable<string> Copies() =>
        Directory.Exists(store.PathOf(CopyFolder)) ? Directory.GetFiles(store.PathOf(CopyFolder), "player-*.json").Order(StringComparer.Ordinal) : [];

    public async Task ResetAsync(CancellationToken ct = default)
    {
        await _lock.WaitAsync(ct);
        try
        {
            var path = store.PathOf(FileName);
            if (File.Exists(path)) File.Move(path, store.PathOf("save/player.backup.json"), overwrite: true);
        }
        finally
        {
            _lock.Release();
        }
    }
}
