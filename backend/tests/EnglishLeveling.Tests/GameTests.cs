using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;

namespace EnglishLeveling.Tests;

public sealed class GameTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    private List<string> RightAnswers(Guid id)
    {
        var q = _world.Sessions.Find(id)!.Current;
        return q.Input == InputKinds.Choice ? [q.Choices.Single(q.Accepted[0].Contains)] : q.Accepted.Select(a => a[0]).ToList();
    }

    private async Task<List<AnswerResultDto>> Play(string mode, string rank = "E", bool right = true, string? tense = null)
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest(mode, rank, tense), Ct);
        var results = new List<AnswerResultDto>();
        while (results.LastOrDefault()?.Result is null)
            results.Add(await _world.Quiz.AnswerAsync(state.SessionId,
                new AnswerRequest(results.Count, right ? RightAnswers(state.SessionId) : ["zzz"]), Ct));
        return results;
    }

    private Task Set(Action<EnglishLeveling.Domain.Entities.Player> change) => _world.Players.UpdateAsync(p => { change(p); return 0; });

    [Theory]
    [InlineData("en-fr"), InlineData("fr-en"), InlineData("mixed"), InlineData("conjugation"), InlineData("irregular"), InlineData("dictation"), InlineData("boss")]
    [InlineData("truth"), InlineData("listen"), InlineData("pairs"), InlineData("letters"), InlineData("order"), InlineData("tense"), InlineData("proof"), InlineData("arcade")]
    public async Task Every_mode_can_be_won_in_every_rank(string mode)
    {
        await Set(p => { p.Rank = "S"; p.Level = 40; });
        foreach (var rank in _world.Data.Ranks)
        {
            var results = await Play(mode, rank.Id);
            Assert.All(results, r => Assert.True(r.Correct, $"{rank.Id} {r.Verb} {string.Join('|', r.Expected)}"));
            Assert.True(results[^1].Result!.Success);
            Assert.True(results[^1].Result!.XpTotal > 0);
        }
    }

    [Fact]
    public void Choices_are_four_distinct_with_one_right_answer()
    {
        for (var i = 0; i < 300; i++)
        {
            var q = _world.Questions.Create(new(), i % 2 == 0 ? "en-fr" : "fr-en", _world.Data.Ranks[0], null, [], 0);
            Assert.Equal(4, q.Choices.Distinct().Count());
            Assert.Single(q.Choices, c => q.Accepted[0].Contains(c));
        }
    }

    [Fact]
    public void Stative_verbs_are_never_asked_in_continuous_tenses()
    {
        for (var i = 0; i < 200; i++)
            Assert.False(_world.Questions.Create(new(), "conjugation", _world.Data.Ranks[1], "present-continuous", [], 0).Verb.Stative);
    }

    [Fact]
    public async Task Losing_all_hp_fails_the_gate_without_reward()
    {
        var results = await Play("en-fr", right: false);
        Assert.Equal(4, results.Count);
        Assert.False(results[^1].Result!.Success);
        var player = await _world.Player.GetAsync(Ct);
        Assert.Equal((0, 0, 0), (player.TotalXp, player.Gold, player.GatesCleared));
        Assert.True(player.DueVerbs > 0);
        var review = await _world.Quiz.StartAsync(new StartQuizRequest("review", "E", null), Ct);
        Assert.Equal(player.DueVerbs, review.Total);
    }

    [Fact]
    public async Task Same_question_cannot_be_answered_twice()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("en-fr", "E", null), Ct);
        await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, ["zzz"]), Ct);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, ["zzz"]), Ct));
    }

    [Fact]
    public async Task Locked_gates_and_bosses_are_refused()
    {
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.StartAsync(new StartQuizRequest("en-fr", "D", null), Ct));
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.StartAsync(new StartQuizRequest("boss", "E", null), Ct));
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.StartAsync(new StartQuizRequest("review", "E", null), Ct));
    }

    [Fact]
    public async Task Beating_the_boss_ranks_up_once()
    {
        await Set(p => p.Level = 4);
        var results = await Play("boss");
        Assert.Contains(results[^1].Events, e => e.Type == "rank-up");
        Assert.Equal("D", (await _world.Player.GetAsync(Ct)).Rank);
        await Play("boss");
        Assert.Equal("D", (await _world.Player.GetAsync(Ct)).Rank);
    }

    [Fact]
    public async Task Fifth_correct_answer_extracts_the_shadow_once()
    {
        var events = new List<GameEventDto>();
        await Set(p => { foreach (var v in _world.Data.Verbs) p.Mastery[v.Id] = new() { Score = 4 }; });
        events.AddRange((await Play("en-fr")).SelectMany(r => r.Events));
        Assert.Equal(8, events.Count(e => e.Type == "shadow"));
        Assert.Equal(8, (await _world.Player.GetAsync(Ct)).Shadows);
    }

    [Fact]
    public async Task Daily_quest_rewards_once_then_streak_grows_and_breaks()
    {
        async Task<int> CompleteDay()
        {
            var events = new List<GameEventDto>();
            for (var i = 0; i < 2; i++)
                foreach (var mode in new[] { "en-fr", "fr-en", "conjugation" })
                    events.AddRange((await Play(mode)).SelectMany(r => r.Events));
            var training = await _world.Courses.StartAsync("e-present", Ct);
            foreach (var q in _world.Trainings.Find(training.SessionId)!.Questions.ToList()) _world.Courses.Answer(training.SessionId, new(q.Index, q.Right));
            events.AddRange((await _world.Courses.FinishAsync(training.SessionId, Ct)).Events);
            return events.Count(e => e.Type == "quest");
        }

        Assert.Equal(1, await CompleteDay());
        Assert.Equal(0, await CompleteDay());
        _world.Clock.Now = _world.Clock.Now.AddDays(1);
        Assert.Equal(1, await CompleteDay());
        Assert.Equal(2, (await _world.Player.GetAsync(Ct)).Streak);

        await Set(p => p.Inventory["shield"] = 1);
        _world.Clock.Now = _world.Clock.Now.AddDays(2);
        var saved = await _world.Player.GetAsync(Ct);
        Assert.Equal((2, 0), (saved.Streak, saved.Inventory["shield"]));
        Assert.NotNull(saved.Notice);

        _world.Clock.Now = _world.Clock.Now.AddDays(3);
        var lost = await _world.Player.GetAsync(Ct);
        Assert.Equal((0, 2), (lost.Streak, lost.BestStreak));
    }

    [Fact]
    public async Task Levels_carry_over_extra_xp()
    {
        var events = new List<GameEventDto>();
        await Set(p => _world.Progression.AddXp(p, 100 + 160 + 5, events));
        var player = await _world.Player.GetAsync(Ct);
        Assert.Equal((3, 5, 6), (player.Level, player.Xp, player.StatPoints));
        Assert.Equal(2, events.Count);
        Assert.Equal(220, Progression.XpForNext(3));
    }

    [Fact]
    public async Task Shop_potion_hint_and_elixir()
    {
        await Assert.ThrowsAsync<ConflictException>(() => _world.Shop.BuyAsync("potion", Ct));
        await Set(p => p.Gold = 160);
        await _world.Shop.BuyAsync("potion", Ct);
        Assert.Equal(0, (await _world.Shop.BuyAsync("elixir", Ct)).Gold);
        await _world.Shop.UseElixirAsync(Ct);

        var state = await _world.Quiz.StartAsync(new StartQuizRequest("en-fr", "E", null), Ct);
        Assert.True(state.DoubleXp);
        Assert.False((await _world.Player.GetAsync(Ct)).DoubleXpArmed);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.UsePotionAsync(state.SessionId, Ct));
        await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, ["zzz"]), Ct);
        Assert.Equal(new PotionDto(4, 0), await _world.Quiz.UsePotionAsync(state.SessionId, Ct));

        var right = RightAnswers(state.SessionId)[0];
        var hint = await _world.Quiz.UseHintAsync(state.SessionId, Ct);
        Assert.Equal(2, hint.RemovedChoices.Count);
        Assert.DoesNotContain(right, hint.RemovedChoices);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.UseHintAsync(state.SessionId, Ct));
        Assert.Equal(20, (await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(1, [right]), Ct)).XpGained);
    }

    [Fact]
    public async Task Reset_starts_over()
    {
        await _world.Player.AwakenAsync("  Test ", Ct);
        Assert.Equal("Test", (await _world.Player.GetAsync(Ct)).Name);
        Assert.Equal("", (await _world.Player.ResetAsync(Ct)).Name);
    }
}
