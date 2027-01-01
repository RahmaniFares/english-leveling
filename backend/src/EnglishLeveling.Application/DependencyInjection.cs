using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Application.Validators;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishLeveling.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(Random.Shared);
        services.AddScoped<Progression>();
        services.AddScoped<QuestionFactory>();
        services.AddScoped<IPlayerService, PlayerService>();
        services.AddScoped<IQuizService, QuizService>();
        services.AddScoped<IShopService, ShopService>();
        services.AddScoped<IGiftService, GiftService>();
        services.AddScoped<ICodexService, CodexService>();
        services.AddScoped<ICourseService, CourseService>();

        foreach (var result in AssemblyScanner.FindValidatorsInAssemblyContaining<StartQuizRequestValidator>())
            services.AddSingleton(result.InterfaceType, result.ValidatorType);
        return services;
    }
}
