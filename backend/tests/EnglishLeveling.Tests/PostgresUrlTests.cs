using EnglishLeveling.Infrastructure.Persistence;
using Npgsql;

namespace EnglishLeveling.Tests;

public class PostgresUrlTests
{
    [Theory]
    [InlineData("postgresql://postgres.abc:secret@aws-0-eu-west-3.pooler.supabase.com:5432/postgres", "secret")]
    [InlineData("postgres://postgres.abc:p@ss:w/rd#1@aws-0-eu-west-3.pooler.supabase.com:5432/postgres?pgbouncer=true", "p@ss:w/rd#1")]
    [InlineData("  postgresql://postgres.abc:p%40ss@aws-0-eu-west-3.pooler.supabase.com/postgres\n", "p@ss")]
    [InlineData("Host=aws-0-eu-west-3.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.abc;Password=secret;SSL Mode=Require", "secret")]
    public void Supabase_addresses_are_understood(string value, string password)
    {
        var c = new NpgsqlConnectionStringBuilder(PostgresUrl.ToConnectionString(value));
        Assert.Equal(("aws-0-eu-west-3.pooler.supabase.com", 5432, "postgres", "postgres.abc", password, SslMode.Require),
            (c.Host, c.Port, c.Database, c.Username, c.Password, c.SslMode));
    }

    [Fact]
    public void An_incomplete_address_is_refused() =>
        Assert.Throws<FormatException>(() => PostgresUrl.ToConnectionString("postgresql://aws-0-eu-west-3.pooler.supabase.com:5432/postgres"));
}
