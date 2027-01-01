using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

/// <summary>Entraînement complet d'un temps : la jauge n'est pleine que lorsque toutes les phrases ont été écrites.</summary>
public sealed class DrillTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    [Fact]
    public void Every_verb_is_asked_in_every_form_with_every_person()
    {
        foreach (var tense in _world.Data.Tenses)
        {
            var cases = TenseDrill.Cases(tense, _world.Data.Verbs);
            var verbs = _world.Data.Verbs.Where(v => !(tense.Continuous && v.Stative)).ToList();
            Assert.Equal(verbs.Count * (tense.Id == "present-simple" ? 4 : 3), cases.Count);
            Assert.Equal(cases.Count, cases.Select(c => (c.Verb.Id, c.Bit)).Distinct().Count());
            foreach (var form in new[] { VerbForms.Affirmative, VerbForms.Negative, VerbForms.Interrogative })
            {
                Assert.Equal(verbs, cases.Where(c => c.Form == form).Select(c => c.Verb).Distinct());
                Assert.Equal(Conjugator.Subjects.Order(), cases.Where(c => c.Form == form).SelectMany(c => c.Subjects).Distinct().Order());
            }
        }
    }

    [Fact]
    public void Questions_go_through_every_sentence_before_repeating_one()
    {
        var player = new Player();
        foreach (var tense in _world.Data.Tenses)
        {
            var total = TenseDrill.Cases(tense, _world.Data.Verbs).Count;
            List<Verb> used = [];
            for (var i = 0; i < total; i++)
            {
                var q = _world.Questions.Create(player, QuizModes.Drill, _world.Data.Ranks[0], tense.Id, used, i);
                Assert.Contains(q.Subject, q.Case!.Subjects);
                Assert.True(TenseDrill.Mark(player, tense, q.Case, true), $"{tense.Id} {q.Verb.Base} {q.Form}");
                used.Add(q.Verb);
            }
            var progress = TenseDrill.Progress(player, tense, _world.Data.Verbs);
            Assert.Equal((total, total, 0), (progress.Done, progress.Total, progress.Missed));
        }
    }

    [Fact]
    public async Task Playing_to_the_end_fills_the_gauge_and_gives_one_epic_chest()
    {
        const string tense = "present-simple";
        const int left = 45;
        var cases = TenseDrill.Cases(_world.Questions.FindTense(tense), _world.Data.Verbs);
        var total = cases.Count;
        await _world.Players.UpdateAsync(p => cases.SkipLast(left).Count(c => TenseDrill.Mark(p, _world.Questions.FindTense(tense), c, true)), Ct);
        int answers = 0, wrong = 0, finished = 0;
        var epics = (await Saved()).Chests.GetValueOrDefault(Chests.Epic);
        for (var done = total - left; done < total;)
        {
            var state = await Start(tense);
            var id = state.SessionId;
            for (AnswerResultDto? answer = null; answer?.Result is null;)
            {
                var question = _world.Sessions.Find(id)!.Current;
                // Une réponse fausse de temps en temps : la phrase doit revenir.
                var miss = ++answers % 7 == 0;
                if (miss) wrong++;
                answer = await _world.Quiz.AnswerAsync(id, new AnswerRequest(question.Index, [miss ? "nope" : question.Accepted[0][0]]), Ct);
                Assert.Equal(!miss, answer.Correct);
                Assert.Equal(answer.Drill!.Done, answer.Drill.Forms.Sum(f => f.Done));
                done = answer.Drill.Done;
                finished += answer.Events.Count(e => e.Type == "drill");
            }
        }
        Assert.Equal(left + wrong, answers);
        Assert.Equal(1, finished);
        var player = await Saved();
        Assert.Empty(player.Drills[tense].Missed);
        // Les coffres épiques peuvent aussi venir des contrats et du butin : au moins un de plus.
        Assert.True(player.Chests[Chests.Epic] > epics);
        Assert.Equal(10, (await Start(tense)).Total);
    }

    [Fact]
    public async Task A_mistake_costs_no_life_keeps_the_gauge_and_comes_back()
    {
        var state = await Start("past-simple");
        var missed = _world.Sessions.Find(state.SessionId)!.Current.Case!;
        var answer = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, ["nope"]), Ct);
        Assert.Equal((state.MaxHp, 0, 1), (answer.Hp, answer.Drill!.Done, answer.Drill.Missed));

        var seen = new List<DrillCase>();
        for (var i = 1; i < 10; i++)
        {
            var q = _world.Sessions.Find(state.SessionId)!.Current;
            seen.Add(q.Case!);
            await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(i, [q.Accepted[0][0]]), Ct);
        }
        Assert.DoesNotContain(seen.Take(3), c => c.Verb == missed.Verb);
        Assert.Contains(seen, c => c.Verb == missed.Verb && c.Bit == missed.Bit);
    }

    [Fact]
    public async Task Any_tense_can_be_trained_without_timer_or_hint_even_at_rank_e()
    {
        foreach (var tense in _world.Data.Tenses)
        {
            var state = await Start(tense.Id, "S");
            Assert.Equal(("E", tense.Name, 0, tense.Name), (state.Rank, state.GateName, state.Question.Seconds, state.Question.TenseName));
            await Assert.ThrowsAsync<ConflictException>(() => _world.Quiz.UseHintAsync(state.SessionId, Ct));
        }
        await Assert.ThrowsAsync<NotFoundException>(() => Start("nope"));
    }

    [Fact]
    public async Task A_careless_series_earns_no_bonus()
    {
        var state = await Start("past-simple");
        AnswerResultDto? answer = null;
        for (var i = 0; i < 10; i++) answer = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(i, ["nope"]), Ct);
        Assert.False(answer!.Result!.Success);
        Assert.Equal((0, 0), (answer.Result.XpTotal, answer.Result.Gold));
        Assert.Empty(answer.Result.Chests);
    }

    [Fact]
    public async Task The_gauge_survives_a_restart_and_shows_in_the_grimoire()
    {
        var state = await Start("past-simple");
        await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(0, [_world.Sessions.Find(state.SessionId)!.Current.Accepted[0][0]]), Ct);
        var tenses = await new CodexService(_world.Players, _world.Data).GetTensesAsync(Ct);
        Assert.Equal(1, tenses.Single(t => t.Id == "past-simple").Drill.Done);
        Assert.All(tenses.Where(t => t.Id != "past-simple"), t => Assert.Equal(0, t.Drill.Done));
    }

    private Task<QuizStateDto> Start(string tense, string rank = "E") => _world.Quiz.StartAsync(new StartQuizRequest(QuizModes.Drill, rank, tense), Ct);
    private Task<Player> Saved() => _world.Players.UpdateAsync(p => p, Ct);
}
