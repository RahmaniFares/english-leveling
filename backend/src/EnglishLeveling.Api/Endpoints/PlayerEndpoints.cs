using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class PlayerEndpoints
{
    public static void MapPlayerEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/player").WithTags("Player");

        group.MapGet("/", async (IPlayerService service, CancellationToken ct) => Results.Ok(await service.GetAsync(ct)))
            .Produces<PlayerDto>().WithName("GetPlayer");

        app.MapGet("/api/languages", async (IPlayerService service, CancellationToken ct) => Results.Ok(await service.GetLanguagesAsync(ct)))
            .WithTags("Player").Produces<IReadOnlyList<LanguageDto>>().WithName("GetLanguages");

        group.MapPost("/awaken", async (AwakenRequest request, IPlayerService service, CancellationToken ct) =>
                Results.Ok(await service.AwakenAsync(request.Name, ct)))
            .AddEndpointFilter<ValidationFilter<AwakenRequest>>()
            .Produces<PlayerDto>().ProducesValidationProblem().WithName("AwakenPlayer");

        group.MapPost("/stats", async (SpendStatRequest request, IPlayerService service, CancellationToken ct) =>
                Results.Ok(await service.SpendStatPointsAsync(request.Stat, request.Count, ct)))
            .AddEndpointFilter<ValidationFilter<SpendStatRequest>>()
            .Produces<PlayerDto>().ProducesValidationProblem().ProducesProblem(409).WithName("SpendStatPoint");

        group.MapPost("/title", async (EquipTitleRequest request, IPlayerService service, CancellationToken ct) =>
                Results.Ok(await service.EquipTitleAsync(request.Title, ct)))
            .AddEndpointFilter<ValidationFilter<EquipTitleRequest>>()
            .Produces<PlayerDto>().ProducesValidationProblem().ProducesProblem(409).WithName("EquipTitle");

        group.MapPost("/notice/dismiss", async (IPlayerService service, CancellationToken ct) =>
                Results.Ok(await service.DismissNoticeAsync(ct)))
            .Produces<PlayerDto>().WithName("DismissNotice");

        group.MapPost("/reset", async (IPlayerService service, CancellationToken ct) => Results.Ok(await service.ResetAsync(ct)))
            .Produces<PlayerDto>().WithName("ResetPlayer");
    }
}
