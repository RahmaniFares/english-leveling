using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;

namespace EnglishLeveling.Infrastructure.Repositories;

public sealed class JsonGameDataRepository(JsonStore store) : IGameDataRepository
{
    public IReadOnlyList<Verb> Verbs => Read<List<Verb>>("verbs.json");
    public IReadOnlyList<Tense> Tenses => Read<List<Tense>>("tenses.json");
    public IReadOnlyList<Rank> Ranks => Read<List<Rank>>("ranks.json");
    public IReadOnlyList<Achievement> Achievements => Read<List<Achievement>>("achievements.json");
    public IReadOnlyList<Item> Items => Read<List<Item>>("items.json");
    public DailyQuest Quest => Read<DailyQuest>("quests.json");
    public IReadOnlyList<Course> Courses => Read<List<Course>>("courses.json");
    public IReadOnlyList<Card> Cards => Read<List<Card>>("cards.json");
    public IReadOnlyList<Chest> Chests => Read<List<Chest>>("chests.json");
    public IReadOnlyList<Contract> Contracts => Read<List<Contract>>("contracts.json");

    /// <summary>Les données pour apprendre le français sont dans le dossier « fr ».</summary>
    private T Read<T>(string file) where T : class => store.ReadCached<T>(Learning.IsFrench ? "fr/" + file : file);
}
