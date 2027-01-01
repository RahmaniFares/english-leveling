namespace EnglishLeveling.Application.Dtos.Shop;

public sealed record BuyRequest(string ItemId);
public sealed record ShopItemDto(string Id, string Name, string Description, int Price, string Icon, int Owned);
