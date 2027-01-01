using EnglishLeveling.Application.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Api.Middleware;

public sealed class GlobalExceptionHandler(IProblemDetailsService problems, ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        var (status, title) = exception switch
        {
            NotFoundException => (StatusCodes.Status404NotFound, exception.Message),
            ConflictException => (StatusCodes.Status409Conflict, exception.Message),
            UnauthorizedException => (StatusCodes.Status401Unauthorized, exception.Message),
            BadHttpRequestException => (StatusCodes.Status400BadRequest, T("Requête invalide.", "Invalid request.")),
            _ => (StatusCodes.Status500InternalServerError, T("Erreur interne du serveur.", "Internal server error."))
        };
        if (status == StatusCodes.Status500InternalServerError) logger.LogError(exception, "Erreur non gérée");
        context.Response.StatusCode = status;
        return await problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = { Status = status, Title = title }
        });
    }
}
