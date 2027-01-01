using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Courses;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class CourseEndpoints
{
    public static void MapCourseEndpoints(this IEndpointRouteBuilder app)
    {
        var courses = app.MapGroup("/api/courses").WithTags("Courses");

        courses.MapGet("/", async (ICourseService service, CancellationToken ct) => Results.Ok(await service.GetCoursesAsync(ct)))
            .Produces<CoursesDto>().WithName("GetCourses");

        courses.MapGet("/units/{id}", async (string id, ICourseService service, CancellationToken ct) => Results.Ok(await service.GetLessonAsync(id, ct)))
            .Produces<LessonDto>().ProducesProblem(404).WithName("GetLesson");

        var training = app.MapGroup("/api/training").WithTags("Training");

        training.MapPost("/start", async (StartTrainingRequest request, ICourseService service, CancellationToken ct) =>
                Results.Ok(await service.StartAsync(request.UnitId, ct)))
            .AddEndpointFilter<ValidationFilter<StartTrainingRequest>>()
            .Produces<TrainingDto>().ProducesValidationProblem().ProducesProblem(404).ProducesProblem(409).WithName("StartTraining");

        training.MapGet("/{id:guid}", (Guid id, ICourseService service) => Results.Ok(service.Resume(id)))
            .Produces<TrainingDto>().ProducesProblem(404).WithName("ResumeTraining");

        training.MapPost("/{id:guid}/answer", (Guid id, TrainingAnswerRequest request, ICourseService service) =>
                Results.Ok(service.Answer(id, request)))
            .AddEndpointFilter<ValidationFilter<TrainingAnswerRequest>>()
            .Produces<TrainingFeedbackDto>().ProducesValidationProblem().ProducesProblem(404).ProducesProblem(409).WithName("AnswerTraining");

        training.MapPost("/{id:guid}/finish", async (Guid id, ICourseService service, CancellationToken ct) =>
                Results.Ok(await service.FinishAsync(id, ct)))
            .Produces<TrainingResultDto>().ProducesProblem(404).WithName("FinishTraining");
    }
}
