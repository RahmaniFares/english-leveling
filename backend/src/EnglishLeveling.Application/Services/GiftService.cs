using System.Globalization;
using EnglishLeveling.Application.Dtos.Gifts;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Mappings;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

/// <summary>Cadeau du jour, paliers de la semaine, coffres et collection de cartes. Tout se gagne en jouant, jamais avec de l'argent réel.</summary>
public sealed class GiftService(
    IPlayerRepository players, IGameDataRepository data, Progression progression, QuestionFactory questions, Random random) : IGiftService
{
    private const int CardXp = 15;

    private sealed record Gift(string Label, string Icon, int Gold = 0, string? Item = null, string? Chest = null);

    private static Gift[] Calendar =>
    [
        new(T("50 or", "50 gold"), "coin", Gold: 50),
        new("Potion", "potion", Item: "potion"),
        new(T("Coffre d'ombre", "Shadow chest"), "chest", Chest: Chests.Common),
        new(T("Parchemin", "Scroll"), "scroll", Item: "scroll"),
        new(T("120 or", "120 gold"), "coin", Gold: 120),
        new(T("Élixir", "Elixir"), "elixir", Item: "elixir"),
        new(T("Coffre du Monarque", "Monarch's chest"), "chest", Chest: Chests.Epic)
    ];

    /// <summary>Jours joués dans la semaine : sept ne sont jamais demandés, il reste de la place pour se reposer.</summary>
    private static readonly (int Days, string Chest)[] WeekSteps = [(2, Chests.Common), (4, Chests.Rare), (6, Chests.Epic)];

    private static readonly Dictionary<string, int> Refunds = new() { ["common"] = 25, ["rare"] = 60, ["epic"] = 150, ["legendary"] = 400 };

    public Task<GiftsDto> GetAsync(CancellationToken ct) => UpdateAsync(p =>
    {
        var ready = p.LastGiftOn != progression.Today;
        // Case du jour : la prochaine à prendre, ou celle qui vient d'être prise.
        var current = (ready ? p.GiftsClaimed : p.GiftsClaimed - 1) % Calendar.Length;
        return new GiftsDto(
            Calendar.Select((g, i) => new GiftDayDto(i + 1, g.Label, g.Icon, g.Chest, i < current || (i == current && !ready), i == current)).ToList(), ready,
            data.Chests.Select(c => new ChestDto(c.Id, c.Name, c.Rank, p.Chests.GetValueOrDefault(c.Id), c.Price,
                T($"1 carte, {c.GoldMin} à {c.GoldMax} or, {c.Items} objet{(c.Items > 1 ? "s" : "")}", $"1 card, {c.GoldMin} to {c.GoldMax} gold, {c.Items} item{(c.Items > 1 ? "s" : "")}"), c.Odds)).ToList(),
            progression.TodayContracts().Select(c => new ContractDto(c.Id, c.Name, Math.Min(c.Target, p.Daily.Stats.GetValueOrDefault(c.Metric)), c.Target,
                p.Daily.Contracts.Contains(c.Id), c.Chest, c.Mode)).ToList(),
            ActiveDays(p), WeekSteps.Select(s => new WeekStepDto(s.Days, s.Chest, ActiveDays(p) >= s.Days, p.WeekClaimed.Contains(s.Days))).ToList(),
            p.Cards.Count, data.Cards.Count, Due(p).Count);
    }, ct);

    public Task<RewardDto> ClaimDailyAsync(CancellationToken ct) => UpdateAsync(p =>
    {
        if (p.LastGiftOn == progression.Today) throw new ConflictException(T("Cadeau déjà reçu : le prochain arrive demain.", "Gift already claimed: the next one comes tomorrow."));
        var gift = Calendar[p.GiftsClaimed % Calendar.Length];
        p.GiftsClaimed++;
        p.LastGiftOn = progression.Today;
        p.Gold += gift.Gold;
        if (gift.Item is not null) p.Inventory[gift.Item] = p.Inventory.GetValueOrDefault(gift.Item) + 1;
        if (gift.Chest is not null) Progression.GiveChest(p, gift.Chest);
        return new RewardDto(gift.Label, gift.Chest);
    }, ct);

    public Task<RewardDto> ClaimWeekAsync(int days, CancellationToken ct) => UpdateAsync(p =>
    {
        var step = WeekSteps.FirstOrDefault(s => s.Days == days);
        if (step.Chest is null) throw new NotFoundException(T("Palier inconnu.", "Unknown step."));
        if (ActiveDays(p) < days) throw new ConflictException(T($"Joue {days} jours cette semaine pour ouvrir ce palier.", $"Play {days} days this week to open this step."));
        if (!p.WeekClaimed.Add(days)) throw new ConflictException(T("Récompense déjà reçue.", "Reward already claimed."));
        Progression.GiveChest(p, step.Chest);
        return new RewardDto(Find(step.Chest).Name, step.Chest);
    }, ct);

    public Task<PlayerDto> BuyChestAsync(string chestId, CancellationToken ct) => UpdateAsync(p =>
    {
        var chest = Find(chestId);
        if (p.Gold < chest.Price) throw new ConflictException(T("Pas assez d'or.", "Not enough gold."));
        p.Gold -= chest.Price;
        Progression.GiveChest(p, chest.Id);
        return p.ToDto(data, progression, questions);
    }, ct);

    public Task<OpenedChestDto> OpenChestAsync(string chestId, CancellationToken ct) => UpdateAsync(p =>
    {
        var chest = Find(chestId);
        if (p.Chests.GetValueOrDefault(chest.Id) == 0) throw new ConflictException(T("Tu n'as pas ce coffre.", "You don't have this chest."));
        p.Chests[chest.Id]--;
        p.Increment("chests");

        var gold = random.Next(chest.GoldMin, chest.GoldMax + 1);
        var items = Enumerable.Range(0, chest.Items).Select(_ => progression.DropItem(p).Name).ToList();
        var card = Draw(p, chest);
        var isNew = p.Cards.TryAdd(card.Id, new Recall());
        var refund = isNew ? 0 : Refunds[card.Rarity];
        p.Gold += gold + refund;

        var events = new List<GameEventDto>();
        progression.CheckAchievements(p, events);
        return new OpenedChestDto(chest.Name, chest.Rank, gold, items, Show(p, card), isNew, refund, events);
    }, ct);

    public Task<IReadOnlyList<CardDto>> GetCardsAsync(CancellationToken ct) =>
        UpdateAsync<IReadOnlyList<CardDto>>(p => data.Cards.Select(c => Show(p, c)).ToList(), ct);

    /// <param name="after">Carte qui vient d'être posée : on évite de la reposer tout de suite.</param>
    public Task<CardChallengeDto> GetChallengeAsync(string? after, CancellationToken ct) => UpdateAsync(p =>
    {
        var due = Due(p);
        if (due.Count == 0) throw new ConflictException(T("Aucune carte à revoir pour l'instant.", "No cards to review for now."));
        var pool = due.Count > 1 ? due.Where(c => c.Id != after).ToList() : due;
        var card = pool[random.Next(pool.Count)];
        var others = data.Cards.Where(c => c != card).Select(c => c.Meaning).ToArray();
        random.Shuffle(others);
        var choices = others.Take(3).Append(card.Meaning).ToArray();
        random.Shuffle(choices);
        return new CardChallengeDto(card.Id, card.Rarity, card.Text, choices, due.Count);
    }, ct);

    public Task<CardAnswerDto> AnswerChallengeAsync(CardAnswerRequest request, CancellationToken ct) => UpdateAsync(p =>
    {
        var card = Due(p).FirstOrDefault(c => c.Id == request.CardId) ?? throw new ConflictException(T("Cette carte n'est pas à revoir.", "This card is not due for review."));
        var correct = request.Answer == card.Meaning;
        var events = new List<GameEventDto>();
        var xp = 0;
        if (correct)
        {
            p.Cards[card.Id].Remember(progression.Today);
            xp = (int)Math.Round(CardXp * Progression.XpFactor(p));
            progression.AddXp(p, xp, events);
            progression.CheckAchievements(p, events);
        }
        else p.Cards[card.Id].Forget(progression.Today);
        return new CardAnswerDto(correct, Show(p, card), xp, Due(p).Count, events);
    }, ct);

    /// <summary>Tire la rareté selon les chances affichées, puis une carte de cette rareté, en priorité une qui manque.</summary>
    private Card Draw(Player p, Chest chest)
    {
        var roll = random.Next(chest.Odds.Values.Sum());
        var rarity = chest.Odds.First(o => (roll -= o.Value) < 0).Key;
        var all = data.Cards.Where(c => c.Rarity == rarity).ToList();
        var missing = all.Where(c => !p.Cards.ContainsKey(c.Id)).ToList();
        var pool = missing.Count > 0 ? missing : all;
        return pool[random.Next(pool.Count)];
    }

    private List<Card> Due(Player p) => data.Cards.Where(c => p.Cards.TryGetValue(c.Id, out var r) && r.IsDue(progression.Today)).ToList();

    private CardDto Show(Player p, Card c) => p.Cards.TryGetValue(c.Id, out var recall)
        ? new CardDto(c.Id, c.Rarity, c.Text, c.Meaning, c.Example, recall.Score, recall.IsDue(progression.Today))
        : new CardDto(c.Id, c.Rarity, null, null, null, 0, false);

    private DateOnly Monday => progression.Today.AddDays(-(((int)progression.Today.DayOfWeek + 6) % 7));

    private int ActiveDays(Player p) => Enumerable.Range(0, 7).Count(i =>
        p.XpHistory.GetValueOrDefault(Monday.AddDays(i).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) > 0);

    private Chest Find(string id) => data.Chests.FirstOrDefault(c => c.Id == id) ?? throw new NotFoundException(T("Coffre inconnu.", "Unknown chest."));

    private Task<T> UpdateAsync<T>(Func<Player, T> action, CancellationToken ct) => players.UpdateAsync(p =>
    {
        progression.RollDay(p);
        if (p.WeekOf != Monday)
        {
            p.WeekOf = Monday;
            p.WeekClaimed = [];
        }
        return action(p);
    }, ct);
}
