using EnglishLeveling.Application.Dtos.Codex;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class CodexEndpoints
{
    public static void MapCodexEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/codex").WithTags("Codex");

        group.MapGet("/verbs", async (ICodexService service, CancellationToken ct) => Results.Ok(await service.GetVerbsAsync(ct)))
            .Produces<IReadOnlyList<VerbDto>>().WithName("GetVerbs");

        group.MapGet("/verbs/{id}", (string id, ICodexService service) => Results.Ok(service.GetTable(id)))
            .Produces<VerbTableDto>().ProducesProblem(404).WithName("GetVerbTable");

        group.MapGet("/tenses", async (ICodexService service, CancellationToken ct) => Results.Ok(await service.GetTensesAsync(ct)))
            .Produces<IReadOnlyList<TenseDto>>().WithName("GetTenses");
    }
}
