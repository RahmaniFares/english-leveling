using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Domain.Entities;
using EnglishLeveling.Infrastructure.Persistence;

namespace EnglishLeveling.Infrastructure.Repositories;

public sealed class JsonGameDataRepository(JsonStore store) : IGameDataRepository
{
    public IReadOnlyList<Verb> Verbs => store.ReadCached<List<Verb>>("verbs.json");
    public IReadOnlyList<Tense> Tenses => store.ReadCached<List<Tense>>("tenses.json");
    public IReadOnlyList<Rank> Ranks => store.ReadCached<List<Rank>>("ranks.json");
    public IReadOnlyList<Achievement> Achievements => store.ReadCached<List<Achievement>>("achievements.json");
    public IReadOnlyList<Item> Items => store.ReadCached<List<Item>>("items.json");
    public DailyQuest Quest => store.ReadCached<DailyQuest>("quests.json");
    public IReadOnlyList<Course> Courses => store.ReadCached<List<Course>>("courses.json");
    public IReadOnlyList<Card> Cards => store.ReadCached<List<Card>>("cards.json");
    public IReadOnlyList<Chest> Chests => store.ReadCached<List<Chest>>("chests.json");
    public IReadOnlyList<Contract> Contracts => store.ReadCached<List<Contract>>("contracts.json");
}
