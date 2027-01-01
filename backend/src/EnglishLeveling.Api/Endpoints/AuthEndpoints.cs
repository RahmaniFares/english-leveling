using EnglishLeveling.Api.Extensions;
using EnglishLeveling.Api.Filters;
using EnglishLeveling.Application.Dtos.Auth;
using EnglishLeveling.Application.Interfaces.Services;

namespace EnglishLeveling.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/register", async (RegisterRequest request, IAuthService service, CancellationToken ct) =>
                Results.Ok(await service.RegisterAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<RegisterRequest>>().RequireRateLimiting(AuthExtensions.RegisterLimit)
            .Produces<TokensDto>().ProducesValidationProblem().ProducesProblem(409).ProducesProblem(429).WithName("Register");

        group.MapPost("/login", async (LoginRequest request, IAuthService service, CancellationToken ct) =>
                Results.Ok(await service.LoginAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<LoginRequest>>().RequireRateLimiting(AuthExtensions.LoginLimit)
            .Produces<TokensDto>().ProducesValidationProblem().ProducesProblem(401).ProducesProblem(429).WithName("Login");

        group.MapPost("/refresh", async (RefreshRequest request, IAuthService service, CancellationToken ct) =>
                Results.Ok(await service.RefreshAsync(request.RefreshToken, ct)))
            .AddEndpointFilter<ValidationFilter<RefreshRequest>>()
            .Produces<TokensDto>().ProducesValidationProblem().ProducesProblem(401).WithName("Refresh");

        group.MapPost("/logout", async (RefreshRequest request, IAuthService service, CancellationToken ct) =>
            {
                await service.LogoutAsync(request.RefreshToken, ct);
                return Results.NoContent();
            })
            .AddEndpointFilter<ValidationFilter<RefreshRequest>>().RequireAuthorization()
            .Produces(204).ProducesValidationProblem().ProducesProblem(401).WithName("Logout");

        group.MapGet("/me", async (IAuthService service, CancellationToken ct) => Results.Ok(await service.GetMeAsync(ct)))
            .RequireAuthorization().Produces<UserDto>().ProducesProblem(401).WithName("Me");

        group.MapPost("/change-password", async (ChangePasswordRequest request, IAuthService service, CancellationToken ct) =>
                Results.Ok(await service.ChangePasswordAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<ChangePasswordRequest>>().RequireAuthorization().RequireRateLimiting(AuthExtensions.LoginLimit)
            .Produces<TokensDto>().ProducesValidationProblem().ProducesProblem(401).ProducesProblem(409).ProducesProblem(429).WithName("ChangePassword");
    }
}
