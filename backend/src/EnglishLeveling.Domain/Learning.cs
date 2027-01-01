namespace EnglishLeveling.Domain;

/// <summary>
/// Langue apprise pendant la requête en cours. Chaque langue a ses données, ses règles et sa progression ;
/// les explications sont en français pour qui apprend l'anglais, et en anglais pour qui apprend le français.
/// </summary>
public static class Learning
{
    public const string English = "en";
    public const string French = "fr";
    public static readonly string[] All = [English, French];

    private static readonly AsyncLocal<string?> Chosen = new();

    public static string Current
    {
        get => Chosen.Value ?? English;
        set => Chosen.Value = All.Contains(value) ? value : throw new ArgumentException($"Langue inconnue : {value}.");
    }

    public static bool IsFrench => Current == French;

    /// <summary>Choisit le texte que le joueur comprend.</summary>
    public static string T(string french, string english) => IsFrench ? english : french;
}
