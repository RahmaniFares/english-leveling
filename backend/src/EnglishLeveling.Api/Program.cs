using EnglishLeveling.Api.Endpoints;
using EnglishLeveling.Api.Extensions;
using EnglishLeveling.Api.Middleware;
using EnglishLeveling.Application;
using EnglishLeveling.Infrastructure;
using EnglishLeveling.Infrastructure.Persistence;
using EnglishLeveling.Infrastructure.Security;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);
// Secrets de ce PC, jamais publiés. L'environnement et la ligne de commande restent prioritaires.
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true).AddEnvironmentVariables().AddCommandLine(args);

var dataPath = Path.GetFullPath(builder.Configuration["Data:Path"]!, builder.Environment.ContentRootPath);
var database = builder.Configuration.GetConnectionString("Default") is { } value && !string.IsNullOrWhiteSpace(value) ? value : null;
// En ligne, démarrer sans base donnerait un jeu ouvert à tous, dont la progression disparaît.
if (database is null && builder.Configuration.GetValue<bool>("Database:Required"))
    throw new InvalidOperationException("ConnectionStrings__Default est obligatoire ici.");
var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();

builder.Services.AddApplication();
builder.Services.AddInfrastructure(dataPath, database, jwt);
if (database is not null) builder.Services.AddAccounts(jwt);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o =>
{
    var bearer = new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT",
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
    };
    o.AddSecurityDefinition("Bearer", bearer);
    o.AddSecurityRequirement(new OpenApiSecurityRequirement { [bearer] = [] });
});
builder.Services.AddResponseCompression(o => o.MimeTypes = [.. ResponseCompressionDefaults.MimeTypes, "application/manifest+json"]);

var app = builder.Build();

if (database is not null)
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<DatabaseSetup>().RunAsync(app.Configuration["Account:Email"], app.Configuration["Account:Password"]);
}

app.UseLearning();
app.UseExceptionHandler();
app.UseResponseCompression();
app.UseSameSiteOnly();
app.UseSwagger();
app.UseSwaggerUI();

app.MapGet("/health", () => Results.Ok(new { status = "ok" })).WithTags("Health").WithName("Health");
var game = app.MapGroup("");
if (database is not null)
{
    app.UseAuthentication();
    app.UseAuthorization();
    app.UseRateLimiter();
    app.MapAuthEndpoints();
    game.RequireAuthorization();
}
game.MapPlayerEndpoints();
game.MapQuizEndpoints();
game.MapShopEndpoints();
game.MapCodexEndpoints();
game.MapCourseEndpoints();
game.MapGiftEndpoints();
app.UseFrontend();

app.Run();
