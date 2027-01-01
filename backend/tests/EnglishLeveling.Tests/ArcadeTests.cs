using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

/// <summary>Nouveaux exercices, course contre la montre, tour infinie, contrats, coffres et cartes.</summary>
public sealed class ArcadeTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    private Task Set(Action<Player> change) => _world.Players.UpdateAsync(p => { change(p); return 0; });
    private Task<Player> Saved() => _world.Players.UpdateAsync(p => p);
    private Question Current(Guid id) => _world.Sessions.Find(id)!.Current;

    private static List<string> Right(Question q) => q.Input == InputKinds.Choice
        ? [q.Choices.Single(q.Accepted[0].Contains)] : q.Accepted.Select(a => a[0]).ToList();

    private Task<AnswerResultDto> Answer(Guid id, bool right = true) =>
        _world.Quiz.AnswerAsync(id, new AnswerRequest(Current(id).Index, right ? Right(Current(id)) : ["zzz"]), Ct);

    private IEnumerable<Question> Many(string type, int count = 400) => Enumerable.Range(0, count).Select(i =>
        _world.Questions.Create(new Player(), type, _world.Data.Ranks[i % 6], null, [], i, null, true));

    [Theory]
    [InlineData("truth"), InlineData("listen"), InlineData("tense"), InlineData("proof")]
    public void Choice_questions_have_exactly_one_right_answer(string type)
    {
        foreach (var q in Many(type))
        {
            Assert.Equal(q.Choices.Count, q.Choices.Distinct().Count());
            Assert.True(q.Choices.Count >= (type == "truth" ? 2 : 3), $"{type} {q.Verb.Base} {string.Join('|', q.Choices)}");
            Assert.Single(q.Choices, q.Accepted[0].Contains);
        }
    }

    [Fact]
    public void Wrong_sentences_are_wrong_in_every_tense()
    {
        foreach (var verb in _world.Data.Verbs.Where(v => v.Base != "be" && v.Participle[0] != v.Base))
            foreach (var tense in _world.Data.Tenses)
                foreach (var subject in Conjugator.Subjects)
                {
                    var mistakes = _world.Questions.Mistakes(verb, tense, subject);
                    Assert.True(mistakes.Count >= 2, $"{verb.Base} {tense.Id} {subject}");
                    var valid = _world.Data.Tenses.SelectMany(t => Conjugator.Conjugate(verb, t.Id, subject, VerbForms.Affirmative)).ToHashSet();
                    Assert.DoesNotContain(mistakes, m => valid.Contains($"{subject} {m}"));
                }
    }

    [Fact]
    public void Tiles_rebuild_the_answer_and_are_mixed()
    {
        foreach (var q in Many("order").Concat(Many("letters")))
        {
            var separator = q.Type == "order" ? " " : "";
            var target = q.Accepted[0][0];
            Assert.NotEqual(target, string.Join(separator, q.Choices));
            Assert.Equal(target.Replace(" ", "").Order(), string.Concat(q.Choices).Order());
        }
    }

    [Fact]
    public void Pairs_never_have_two_possible_meanings()
    {
        foreach (var q in Many("pairs"))
        {
            Assert.Equal(4, q.Group.Count);
            Assert.Equal(4, q.Choices.Distinct().Count());
            foreach (var v in q.Group) Assert.Single(q.Choices, c => v.Meanings.Contains(c));
        }
    }

    [Fact]
    public async Task Each_verb_of_a_pair_question_is_remembered_on_its_own()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("pairs", "E", null), Ct);
        var q = Current(state.SessionId);
        List<string> answers = [q.Accepted[1][0], q.Accepted[0][0], q.Accepted[2][0], q.Accepted[3][0]];
        var result = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, answers), Ct);
        Assert.False(result.Correct);
        Assert.Equal(2, result.Explanation!.Rules.Count);
        var p = await Saved();
        Assert.Equal([0, 0, 1, 1], q.Group.Select(v => p.Mastery[v.Id].Correct));
        Assert.Equal([1, 1, 0, 0], q.Group.Select(v => p.Mastery[v.Id].Wrong));
    }

    [Fact]
    public async Task The_tense_to_guess_is_never_sent_to_the_player()
    {
        await Set(p => p.Rank = "S");
        foreach (var mode in new[] { "tense", "proof" })
        {
            var state = await _world.Quiz.StartAsync(new StartQuizRequest(mode, "S", null), Ct);
            Assert.Null(state.Question.TenseName);
            var wrong = await Answer(state.SessionId, right: false);
            Assert.Equal(3, wrong.Explanation!.Rules.Count);
        }
    }

    [Theory]
    [InlineData(true), InlineData(false)]
    public async Task Surprise_dungeon_never_repeats_an_exercise_and_respects_silence(bool audio)
    {
        await Set(p => p.Rank = "S");
        for (var round = 0; round < 12; round++)
        {
            var state = await _world.Quiz.StartAsync(new StartQuizRequest("arcade", "S", null, audio), Ct);
            string? last = null;
            for (AnswerResultDto? r = null; r?.Result is null;)
            {
                var type = Current(state.SessionId).Type;
                Assert.NotEqual(last, type);
                if (!audio) Assert.False(type is "listen" or "dictation");
                last = type;
                r = await Answer(state.SessionId);
                Assert.True(r.Correct, $"{type} {r.Verb}");
            }
        }
    }

    [Fact]
    public async Task Rush_ends_with_the_clock_and_keeps_the_record()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("rush", "E", null), Ct);
        Assert.Equal((true, 60, 0), (state.Endless, state.SecondsLeft, state.Best));
        for (var i = 0; i < 13; i++) Assert.True((await Answer(state.SessionId)).Correct);
        Assert.Equal(InputKinds.Choice, Current(state.SessionId).Input);

        _world.Clock.Now = _world.Clock.Now.AddSeconds(63);
        var end = await Answer(state.SessionId);
        Assert.Equal((13, 13, true, true), (end.Result!.CorrectCount, end.Result.Answered, end.Result.Success, end.Result.Record));
        Assert.Contains("common", end.Result.Chests);
        Assert.Equal(13, (await Saved()).Counters["rushBest"]);

        var again = await _world.Quiz.StartAsync(new StartQuizRequest("rush", "E", null), Ct);
        Assert.Equal(13, again.Best);
        await Answer(again.SessionId);
        Assert.False((await _world.Quiz.RetreatAsync(again.SessionId, Ct)).Result.Record);
    }

    [Fact]
    public async Task Rush_cannot_be_cut_short_by_a_false_timeout()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("rush", "E", null), Ct);
        var early = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, [], TimedOut: true), Ct);
        Assert.Null(early.Result);
        Assert.Equal(state.Hp - 1, early.Hp);
    }

    [Fact]
    public async Task Tower_gets_harder_gives_chests_and_can_be_left_with_the_loot()
    {
        await Set(p => { p.Rank = "C"; p.Chests = []; });
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("tower", "C", null), Ct);
        for (var i = 0; i < 25; i++) Assert.Null((await Answer(state.SessionId)).Result);
        var ranks = _world.Data.Ranks.Select(r => r.Id).ToList();
        Assert.All(_world.Sessions.Find(state.SessionId)!.Used.Take(4), v => Assert.Equal("E", v.Rank));

        var left = await _world.Quiz.RetreatAsync(state.SessionId, Ct);
        Assert.True(left.Result is { Success: true, Record: true, Gold: > 0, CorrectCount: 25 });
        Assert.True(left.Result.Chests.Count(c => c == "common") >= 2);
        Assert.Equal(left.Result.Chests.Count, (await Saved()).Chests.Values.Sum());
        await Assert.ThrowsAsync<NotFoundException>(() => _world.Quiz.RetreatAsync(state.SessionId, Ct));

        var gate = await _world.Quiz.StartAsync(new StartQuizRequest("en-fr", "C", null), Ct);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.RetreatAsync(gate.SessionId, Ct));
    }

    [Fact]
    public async Task Golden_questions_triple_the_xp()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("en-fr", "E", null), Ct);
        var session = _world.Sessions.Find(state.SessionId)!;
        session.Current = session.Current with { Golden = true };
        Assert.Equal(30, (await Answer(state.SessionId)).XpGained);
        Assert.Equal(1, (await Saved()).Counters["golden"]);
    }

    [Fact]
    public async Task Contracts_change_every_day_and_pay_once()
    {
        var days = Enumerable.Range(0, 30).Select(i =>
        {
            _world.Clock.Now = new DateTimeOffset(2026, 2, 1, 9, 0, 0, TimeSpan.Zero).AddDays(i);
            var today = _world.Progression.TodayContracts();
            Assert.Equal(3, today.Select(c => c.Metric).Distinct().Count());
            Assert.Equal(today, _world.Progression.TodayContracts());
            return string.Join(',', today.Select(c => c.Id));
        }).ToList();
        Assert.True(days.Distinct().Count() > 20);

        var contract = _world.Progression.TodayContracts()[0];
        var events = new List<GameEventDto>();
        await Set(p =>
        {
            _world.Progression.RollDay(p);
            p.Chests = [];
            _world.Progression.Track(p, contract.Metric, events, contract.Target - 1);
            Assert.Empty(events);
            _world.Progression.Track(p, contract.Metric, events, contract.Target + 1);
            _world.Progression.Track(p, contract.Metric, events, contract.Target + 2);
            Assert.Equal(1, p.Chests[contract.Chest]);
        });
        Assert.Single(events, e => e.Type == "contract");
        Assert.True((await _world.Gifts.GetAsync(Ct)).Contracts[0].Done);
        Assert.All(_world.Data.Contracts, c => Assert.Contains(c.Mode, QuizModes.All));
    }

    [Fact]
    public async Task Daily_gift_comes_once_a_day_and_never_goes_back()
    {
        Assert.True((await _world.Gifts.GetAsync(Ct)).GiftReady);
        await _world.Gifts.ClaimDailyAsync(Ct);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.ClaimDailyAsync(Ct));
        Assert.Equal((50, false), ((await Saved()).Gold, (await _world.Gifts.GetAsync(Ct)).GiftReady));

        for (var day = 2; day <= 7; day++)
        {
            _world.Clock.Now = _world.Clock.Now.AddDays(3); // jours manqués : on reprend à la case suivante
            var calendar = (await _world.Gifts.GetAsync(Ct)).Calendar;
            Assert.Equal(day, calendar.Single(d => d.Today).Day);
            Assert.Equal(day - 1, calendar.Count(d => d.Claimed));
            await _world.Gifts.ClaimDailyAsync(Ct);
        }
        Assert.Equal(1, (await Saved()).Chests["epic"]);
        Assert.Equal(7, (await _world.Gifts.GetAsync(Ct)).Calendar.Count(d => d.Claimed));
        _world.Clock.Now = _world.Clock.Now.AddDays(1);
        Assert.Equal(0, (await _world.Gifts.GetAsync(Ct)).Calendar.Count(d => d.Claimed));
    }

    [Fact]
    public async Task Week_steps_need_active_days_and_restart_on_monday()
    {
        _world.Clock.Now = new DateTimeOffset(2026, 1, 5, 12, 0, 0, TimeSpan.Zero); // un lundi
        for (var i = 0; i < 2; i++)
        {
            await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.ClaimWeekAsync(2, Ct));
            await Set(p => _world.Progression.AddXp(p, 1, []));
            if (i == 0) _world.Clock.Now = _world.Clock.Now.AddDays(1);
        }
        Assert.Equal("common", (await _world.Gifts.ClaimWeekAsync(2, Ct)).Chest);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.ClaimWeekAsync(2, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => _world.Gifts.ClaimWeekAsync(3, Ct));
        _world.Clock.Now = _world.Clock.Now.AddDays(6);
        var next = await _world.Gifts.GetAsync(Ct);
        Assert.Equal(0, next.ActiveDays);
        Assert.DoesNotContain(next.Week, w => w.Claimed);
    }

    [Fact]
    public async Task Chests_fill_the_collection_then_refund_duplicates()
    {
        Assert.Equal(3, (await _world.Player.GetAsync(Ct)).Chests); // cadeau de bienvenue
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.BuyChestAsync("epic", Ct));
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.OpenChestAsync("epic", Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => _world.Gifts.OpenChestAsync("nope", Ct));

        await Set(p => { p.Chests["common"] = 900; p.Gold = 0; });
        var seen = new HashSet<string>();
        for (var i = 0; i < 900; i++)
        {
            var chest = await _world.Gifts.OpenChestAsync("common", Ct);
            Assert.Equal(seen.Add(chest.Card.Id), chest.IsNew);
            Assert.Equal(chest.IsNew, chest.Refund == 0);
            Assert.InRange(chest.Gold, 30, 70);
        }
        Assert.Equal(_world.Data.Cards.Count, seen.Count);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.OpenChestAsync("common", Ct));
        Assert.Contains("cards-all", (await Saved()).Achievements.Keys);
    }

    [Fact]
    public void Odds_add_up_to_one_hundred_and_every_rarity_has_cards()
    {
        Assert.All(_world.Data.Chests, c => Assert.Equal(100, c.Odds.Values.Sum()));
        Assert.All(_world.Data.Chests.SelectMany(c => c.Odds.Keys), r => Assert.Contains(_world.Data.Cards, c => c.Rarity == r));
        Assert.All(_world.Data.Contracts, k => Assert.Contains(_world.Data.Chests, c => c.Id == k.Chest));
    }

    [Fact]
    public async Task Cards_hide_until_found_and_are_reviewed_over_time()
    {
        Assert.All(await _world.Gifts.GetCardsAsync(Ct), c => Assert.Null(c.Text));
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.GetChallengeAsync(null, Ct));
        var card = (await _world.Gifts.OpenChestAsync("rare", Ct)).Card;

        var ask = await _world.Gifts.GetChallengeAsync(null, Ct);
        Assert.Equal((card.Id, 4), (ask.CardId, ask.Choices.Distinct().Count()));
        Assert.False((await _world.Gifts.AnswerChallengeAsync(new(card.Id, "zzz"), Ct)).Correct);
        var good = await _world.Gifts.AnswerChallengeAsync(new(card.Id, card.Meaning!), Ct);
        Assert.Equal((true, 15, 0), (good.Correct, good.Xp, good.Left));
        await Assert.ThrowsAsync<ConflictException>(() => _world.Gifts.AnswerChallengeAsync(new(card.Id, card.Meaning!), Ct));
        _world.Clock.Now = _world.Clock.Now.AddDays(1);
        Assert.Equal(1, (await _world.Gifts.GetAsync(Ct)).DueCards);
    }
}
