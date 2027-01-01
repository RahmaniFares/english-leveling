using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Shop;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class ShopEndpoints
{
    public static void MapShopEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/shop").WithTags("Shop");

        group.MapGet("/", async (IShopService service, CancellationToken ct) => Results.Ok(await service.GetItemsAsync(ct)))
            .Produces<IReadOnlyList<ShopItemDto>>().WithName("GetShopItems");

        group.MapPost("/buy", async (BuyRequest request, IShopService service, CancellationToken ct) =>
                Results.Ok(await service.BuyAsync(request.ItemId, ct)))
            .AddEndpointFilter<ValidationFilter<BuyRequest>>()
            .Produces<PlayerDto>().ProducesValidationProblem().ProducesProblem(404).ProducesProblem(409).WithName("BuyItem");

        group.MapPost("/elixir/use", async (IShopService service, CancellationToken ct) => Results.Ok(await service.UseElixirAsync(ct)))
            .Produces<PlayerDto>().ProducesProblem(409).WithName("UseElixir");
    }
}
