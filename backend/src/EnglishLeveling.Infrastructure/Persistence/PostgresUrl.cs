using Npgsql;

namespace EnglishLeveling.Infrastructure.Persistence;

public static class PostgresUrl
{
    /// <summary>
    /// Supabase affiche une adresse « postgresql://utilisateur:motdepasse@hôte:port/base », que Npgsql ne lit pas.
    /// Une chaîne « Host=...;Password=... » passe aussi.
    /// </summary>
    public static string ToConnectionString(string value)
    {
        value = value.Trim();
        var scheme = value.IndexOf("://", StringComparison.Ordinal);
        NpgsqlConnectionStringBuilder builder;
        if (scheme < 0) builder = new NpgsqlConnectionStringBuilder(value);
        else
        {
            // Découpée à la main : un mot de passe collé tel quel peut contenir @, : ou /.
            var rest = value[(scheme + 3)..];
            var at = rest.LastIndexOf('@');
            var colon = rest.IndexOf(':');
            if (at < 0 || colon < 0 || colon > at) throw new FormatException("Adresse de base de données incomplète.");
            var server = new Uri("postgresql://" + rest[(at + 1)..]);
            builder = new NpgsqlConnectionStringBuilder
            {
                Host = server.Host, Port = server.Port > 0 ? server.Port : 5432,
                Database = server.AbsolutePath.Trim('/') is { Length: > 0 } name ? name : "postgres",
                Username = Uri.UnescapeDataString(rest[..colon]), Password = Uri.UnescapeDataString(rest[(colon + 1)..at]),
                SslMode = server.IsLoopback ? SslMode.Prefer : SslMode.Require
            };
        }
        // L'offre gratuite de Supabase accepte peu de connexions à la fois.
        builder.MaxPoolSize = Math.Min(builder.MaxPoolSize, 5);
        return builder.ConnectionString;
    }
}
