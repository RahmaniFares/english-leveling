namespace EnglishLeveling.Api.Extensions;

public static class SecurityExtensions
{
    /// <summary>
    /// Le jeu n'a pas de mot de passe : sans ce contrôle, une autre page ouverte dans le navigateur
    /// pourrait envoyer des actions (jusqu'à effacer la progression) au serveur local.
    /// </summary>
    public static void UseSameSiteOnly(this WebApplication app) => app.Use(async (context, next) =>
    {
        var request = context.Request;
        var fromElsewhere = request.Headers["Sec-Fetch-Site"].ToString() is "cross-site" or "same-site";
        if (fromElsewhere && request.Path.StartsWithSegments("/api") && !HttpMethods.IsGet(request.Method))
        {
            await Results.Problem(statusCode: StatusCodes.Status403Forbidden, title: "Requête refusée : elle vient d'un autre site.").ExecuteAsync(context);
            return;
        }
        await next(context);
    });
}
