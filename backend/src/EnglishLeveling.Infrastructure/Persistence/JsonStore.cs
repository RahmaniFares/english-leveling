using System.Collections.Concurrent;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace EnglishLeveling.Infrastructure.Persistence;

public sealed record JsonStoreOptions(string DataPath);

/// <summary>Lecture et écriture des fichiers .json. Un fichier modifié à la main est relu automatiquement.</summary>
public sealed class JsonStore(JsonStoreOptions options)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        IgnoreReadOnlyProperties = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private readonly ConcurrentDictionary<string, (DateTime Stamp, long CheckedAt, object Value)> _cache = new();

    public string PathOf(string file) => Path.Combine(options.DataPath, file);

    public T ReadCached<T>(string file) where T : class
    {
        // Consulter le disque à chaque accès coûte cher : une fois par seconde suffit pour voir une modification.
        var now = Environment.TickCount64;
        var known = _cache.TryGetValue(file, out var entry);
        if (known && now - entry.CheckedAt < 1000) return (T)entry.Value;
        var stamp = File.GetLastWriteTimeUtc(PathOf(file));
        if (known && entry.Stamp == stamp)
        {
            _cache[file] = entry with { CheckedAt = now };
            return (T)entry.Value;
        }
        T value;
        try
        {
            value = JsonSerializer.Deserialize<T>(File.ReadAllText(PathOf(file)), Json) ?? throw new InvalidDataException($"{file} est vide.");
        }
        catch (Exception e) when (known && e is JsonException or IOException or InvalidDataException)
        {
            // Fichier en cours de modification ou mal formé : on garde la dernière version valable et on réessaiera.
            _cache[file] = entry with { CheckedAt = now };
            return (T)entry.Value;
        }
        _cache[file] = (stamp, now, value);
        return value;
    }

    public static string Serialize<T>(T value) => JsonSerializer.Serialize(value, Json);
    public static T? Deserialize<T>(string json) => JsonSerializer.Deserialize<T>(json, Json);

    /// <summary>Écrit dans un fichier temporaire puis le renomme : une coupure ne peut pas corrompre la sauvegarde.</summary>
    public async Task WriteAsync(string file, string content)
    {
        var target = PathOf(file);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        await File.WriteAllTextAsync(target + ".tmp", content);
        File.Move(target + ".tmp", target, overwrite: true);
    }
}
