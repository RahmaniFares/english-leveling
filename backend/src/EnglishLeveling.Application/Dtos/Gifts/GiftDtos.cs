using EnglishLeveling.Application.Dtos.Quizzes;

namespace EnglishLeveling.Application.Dtos.Gifts;

public sealed record GiftsDto(
    IReadOnlyList<GiftDayDto> Calendar, bool GiftReady, IReadOnlyList<ChestDto> Chests, IReadOnlyList<ContractDto> Contracts,
    int ActiveDays, IReadOnlyList<WeekStepDto> Week, int Cards, int TotalCards, int DueCards);

/// <param name="Chest">Coffre offert ce jour-là, s'il y en a un.</param>
public sealed record GiftDayDto(int Day, string Label, string Icon, string? Chest, bool Claimed, bool Today);
/// <param name="Odds">Chances de chaque rareté de carte, en pourcentage : elles sont affichées au joueur.</param>
public sealed record ChestDto(string Id, string Name, string Rank, int Owned, int Price, string Contents, IReadOnlyDictionary<string, int> Odds);
public sealed record ContractDto(string Id, string Name, int Progress, int Target, bool Done, string Chest, string Mode);
public sealed record WeekStepDto(int Days, string Chest, bool Ready, bool Claimed);

/// <param name="Chest">Identifiant du coffre reçu, s'il y en a un.</param>
public sealed record RewardDto(string Label, string? Chest);

/// <param name="Refund">Or reçu à la place d'une carte déjà possédée.</param>
public sealed record OpenedChestDto(
    string Name, string Rank, int Gold, IReadOnlyList<string> Items, CardDto Card, bool IsNew, int Refund, IReadOnlyList<GameEventDto> Events);

/// <param name="English">Null tant que la carte n'est pas obtenue, comme le sens et l'exemple.</param>
public sealed record CardDto(string Id, string Rarity, string? English, string? French, string? Example, int Mastery, bool Due);

public sealed record CardChallengeDto(string CardId, string Rarity, string English, IReadOnlyList<string> Choices, int Left);
public sealed record CardAnswerRequest(string CardId, string Answer);
public sealed record CardAnswerDto(bool Correct, CardDto Card, int Xp, int Left, IReadOnlyList<GameEventDto> Events);
