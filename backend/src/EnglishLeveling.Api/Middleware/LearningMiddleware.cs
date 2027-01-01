using System.Globalization;
using EnglishLeveling.Domain;

namespace EnglishLeveling.Api.Middleware;

public static class LearningMiddleware
{
    public const string Header = "X-Learning";

    /// <summary>Lit la langue apprise. Absente ou inconnue, c'est l'anglais, comme avant l'arrivée du français.</summary>
    public static void UseLearning(this IApplicationBuilder app) => app.Use((context, next) =>
    {
        var asked = context.Request.Headers[Header].ToString();
        Learning.Current = Learning.All.Contains(asked) ? asked : Learning.English;
        // Langue des messages de validation.
        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(Learning.T("fr", "en"));
        return next(context);
    });
}
