using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain;
using EnglishLeveling.Infrastructure.Persistence;
using EnglishLeveling.Infrastructure.Repositories;

namespace EnglishLeveling.Tests;

public sealed class FakeClock(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset Now { get; set; } = now;
    public override DateTimeOffset GetUtcNow() => Now;
    public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.Utc;
}

/// <summary>Le vrai jeu, avec les vrais fichiers .json copiés dans un dossier temporaire.</summary>
public sealed class TestWorld : IDisposable
{
    private readonly string _dir = Directory.CreateTempSubdirectory("english-leveling-").FullName;

    public string Folder => _dir;
    public FakeClock Clock { get; } = new(new DateTimeOffset(2026, 1, 10, 12, 0, 0, TimeSpan.Zero));
    public JsonGameDataRepository Data { get; }
    public JsonPlayerRepository Players { get; }
    public InMemoryQuizSessionRepository Sessions { get; } = new();
    public Progression Progression { get; }
    public QuestionFactory Questions { get; }
    public QuizService Quiz { get; }
    public PlayerService Player { get; }
    public ShopService Shop { get; }
    public GiftService Gifts { get; }
    public InMemoryTrainingSessionRepository Trainings { get; } = new();
    public CourseService Courses { get; }

    /// <param name="language">Langue apprise pendant tout le test.</param>
    public TestWorld(int seed = 1, string language = Learning.English)
    {
        Learning.Current = language;
        Directory.CreateDirectory(Path.Combine(_dir, "fr"));
        foreach (var folder in new[] { "", "fr" })
            foreach (var file in Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", folder), "*.json"))
                File.Copy(file, Path.Combine(_dir, folder, Path.GetFileName(file)));
        var store = new JsonStore(new JsonStoreOptions(_dir));
        var random = new Random(seed);
        Data = new JsonGameDataRepository(store);
        Players = new JsonPlayerRepository(store, Clock);
        Progression = new Progression(Data, Clock, random);
        Questions = new QuestionFactory(Data, Progression, random);
        Quiz = new QuizService(Players, Sessions, Data, Progression, Questions, random);
        Player = new PlayerService(Players, Data, Progression, Questions);
        Courses = new CourseService(Players, Trainings, Data, Progression, random);
        Gifts = new GiftService(Players, Data, Progression, Questions, random);
        Shop = new ShopService(Players, Data, Progression, Questions);
    }

    public void Dispose() => Directory.Delete(_dir, recursive: true);
}
