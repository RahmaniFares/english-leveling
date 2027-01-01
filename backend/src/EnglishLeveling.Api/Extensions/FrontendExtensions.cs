using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;

namespace EnglishLeveling.Api.Extensions;

public static class FrontendExtensions
{
    /// <summary>Sert le build Angular depuis l'API : une seule adresse pour le jeu et ses données.</summary>
    public static void UseFrontend(this WebApplication app)
    {
        var path = Path.GetFullPath(app.Configuration["Frontend:Path"]!, app.Environment.ContentRootPath);
        if (!File.Exists(Path.Combine(path, "index.html")))
        {
            app.Logger.LogWarning("Front non compilé ({Path}). Lance « npm run build » dans frontend/.", path);
            app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
            return;
        }

        var files = new PhysicalFileProvider(path);
        var options = new StaticFileOptions
        {
            FileProvider = files,
            ContentTypeProvider = new FileExtensionContentTypeProvider { Mappings = { [".glb"] = "model/gltf-binary" } },
            // Ces fichiers doivent toujours être revalidés, sinon une nouvelle version n'apparaît pas.
            OnPrepareResponse = c =>
            {
                if (c.File.Name is "index.html" or "ngsw.json" or "ngsw-worker.js" or "manifest.webmanifest")
                    c.Context.Response.Headers.CacheControl = "no-cache";
            }
        };
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
        app.UseStaticFiles(options);
        app.MapFallback("/api/{**path}", () => Results.Problem(statusCode: 404, title: "Route inconnue."));
        app.MapFallbackToFile("index.html", options);
    }
}
