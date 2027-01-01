using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Gifts;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class GiftEndpoints
{
    public static void MapGiftEndpoints(this IEndpointRouteBuilder app)
    {
        var gifts = app.MapGroup("/api/gifts").WithTags("Gifts");

        gifts.MapGet("/", async (IGiftService service, CancellationToken ct) => Results.Ok(await service.GetAsync(ct)))
            .Produces<GiftsDto>().WithName("GetGifts");

        gifts.MapPost("/daily", async (IGiftService service, CancellationToken ct) => Results.Ok(await service.ClaimDailyAsync(ct)))
            .Produces<RewardDto>().ProducesProblem(409).WithName("ClaimDailyGift");

        gifts.MapPost("/week/{days:int}", async (int days, IGiftService service, CancellationToken ct) => Results.Ok(await service.ClaimWeekAsync(days, ct)))
            .Produces<RewardDto>().ProducesProblem(404).ProducesProblem(409).WithName("ClaimWeekStep");

        gifts.MapPost("/chests/{id}/buy", async (string id, IGiftService service, CancellationToken ct) => Results.Ok(await service.BuyChestAsync(id, ct)))
            .Produces<PlayerDto>().ProducesProblem(404).ProducesProblem(409).WithName("BuyChest");

        gifts.MapPost("/chests/{id}/open", async (string id, IGiftService service, CancellationToken ct) => Results.Ok(await service.OpenChestAsync(id, ct)))
            .Produces<OpenedChestDto>().ProducesProblem(404).ProducesProblem(409).WithName("OpenChest");

        var cards = app.MapGroup("/api/cards").WithTags("Cards");

        cards.MapGet("/", async (IGiftService service, CancellationToken ct) => Results.Ok(await service.GetCardsAsync(ct)))
            .Produces<IReadOnlyList<CardDto>>().WithName("GetCards");

        cards.MapGet("/challenge", async (string? after, IGiftService service, CancellationToken ct) => Results.Ok(await service.GetChallengeAsync(after, ct)))
            .Produces<CardChallengeDto>().ProducesProblem(409).WithName("GetCardChallenge");

        cards.MapPost("/challenge", async (CardAnswerRequest request, IGiftService service, CancellationToken ct) =>
                Results.Ok(await service.AnswerChallengeAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<CardAnswerRequest>>()
            .Produces<CardAnswerDto>().ProducesValidationProblem().ProducesProblem(409).WithName("AnswerCardChallenge");
    }
}
