using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class QuizEndpoints
{
    public static void MapQuizEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/gates", async (IQuizService service, CancellationToken ct) => Results.Ok(await service.GetGatesAsync(ct)))
            .WithTags("Quiz").Produces<IReadOnlyList<GateDto>>().WithName("GetGates");

        var group = app.MapGroup("/api/quiz").WithTags("Quiz");

        group.MapPost("/start", async (StartQuizRequest request, IQuizService service, CancellationToken ct) =>
                Results.Ok(await service.StartAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<StartQuizRequest>>()
            .Produces<QuizStateDto>().ProducesValidationProblem().ProducesProblem(404).ProducesProblem(409).WithName("StartQuiz");

        group.MapGet("/{id:guid}", async (Guid id, IQuizService service, CancellationToken ct) => Results.Ok(await service.ResumeAsync(id, ct)))
            .Produces<QuizStateDto>().ProducesProblem(404).WithName("ResumeQuiz");

        group.MapPost("/{id:guid}/answer", async (Guid id, AnswerRequest request, IQuizService service, CancellationToken ct) =>
                Results.Ok(await service.AnswerAsync(id, request, ct)))
            .AddEndpointFilter<ValidationFilter<AnswerRequest>>()
            .Produces<AnswerResultDto>().ProducesValidationProblem().ProducesProblem(404).ProducesProblem(409).WithName("AnswerQuestion");

        group.MapPost("/{id:guid}/hint", async (Guid id, IQuizService service, CancellationToken ct) =>
                Results.Ok(await service.UseHintAsync(id, ct)))
            .Produces<HintDto>().ProducesProblem(404).ProducesProblem(409).WithName("UseHint");

        group.MapPost("/{id:guid}/potion", async (Guid id, IQuizService service, CancellationToken ct) =>
                Results.Ok(await service.UsePotionAsync(id, ct)))
            .Produces<PotionDto>().ProducesProblem(404).ProducesProblem(409).WithName("UsePotion");

        group.MapPost("/{id:guid}/retreat", async (Guid id, IQuizService service, CancellationToken ct) =>
                Results.Ok(await service.RetreatAsync(id, ct)))
            .Produces<RetreatDto>().ProducesProblem(404).ProducesProblem(409).WithName("RetreatFromQuiz");

        group.MapPost("/{id:guid}/abandon", async (Guid id, IQuizService service, CancellationToken ct) =>
            {
                await service.AbandonAsync(id, ct);
                return Results.NoContent();
            })
            .Produces(204).WithName("AbandonQuiz");
    }
}
