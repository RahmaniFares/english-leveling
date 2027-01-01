namespace EnglishLeveling.Domain.Entities;

/// <summary>Carte à collectionner : une expression anglaise utile.</summary>
public sealed record Card(string Id, string Rarity, string English, string French, string Example);

/// <param name="Rank">Rang dont le coffre prend l'apparence.</param>
/// <param name="Odds">Chances de chaque rareté de carte, en pourcentage.</param>
public sealed record Chest(
    string Id, string Name, string Rank, int Price, int GoldMin, int GoldMax, int Items, Dictionary<string, int> Odds);

/// <summary>Mission du jour. <paramref name="Mode"/> est l'épreuve qui permet de la remplir.</summary>
public sealed record Contract(string Id, string Name, string Metric, int Target, string Chest, string Mode);

public static class Chests
{
    public const string Common = "common";
    public const string Rare = "rare";
    public const string Epic = "epic";
}
