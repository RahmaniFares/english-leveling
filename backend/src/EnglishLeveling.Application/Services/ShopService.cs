using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Shop;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Mappings;

namespace EnglishLeveling.Application.Services;

public sealed class ShopService(
    IPlayerRepository players, IGameDataRepository data, Progression progression, QuestionFactory questions) : IShopService
{
    public Task<IReadOnlyList<ShopItemDto>> GetItemsAsync(CancellationToken ct) =>
        players.UpdateAsync<IReadOnlyList<ShopItemDto>>(p => data.Items
            .Select(i => new ShopItemDto(i.Id, i.Name, i.Description, i.Price, i.Icon, p.Inventory.GetValueOrDefault(i.Id))).ToList(), ct);

    public Task<PlayerDto> BuyAsync(string itemId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        progression.RollDay(p);
        var item = data.Items.FirstOrDefault(i => i.Id == itemId) ?? throw new NotFoundException("Objet inconnu.");
        if (p.Gold < item.Price) throw new ConflictException("Pas assez d'or.");
        p.Gold -= item.Price;
        p.Inventory[item.Id] = p.Inventory.GetValueOrDefault(item.Id) + 1;
        return p.ToDto(data, progression, questions);
    }, ct);

    public Task<PlayerDto> UseElixirAsync(CancellationToken ct) => players.UpdateAsync(p =>
    {
        progression.RollDay(p);
        if (p.DoubleXpArmed) throw new ConflictException("Un élixir est déjà actif.");
        var owned = p.Inventory.GetValueOrDefault("elixir");
        if (owned == 0) throw new ConflictException("Tu n'as pas d'élixir.");
        p.Inventory["elixir"] = owned - 1;
        p.DoubleXpArmed = true;
        return p.ToDto(data, progression, questions);
    }, ct);
}
