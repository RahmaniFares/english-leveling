using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

/// <summary>Révision espacée, dictée, reprise d'une partie, copies de sauvegarde.</summary>
public sealed class MemoryTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    private Task Set(Action<Player> change) => _world.Players.UpdateAsync(p => { change(p); return 0; });
    private string SaveFile => Path.Combine(_world.Folder, "save", "player.json");

    [Fact]
    public void Success_on_time_spaces_out_reviews_and_a_mistake_starts_over()
    {
        var day = new DateOnly(2026, 1, 1);
        var recall = new Recall();
        foreach (var expected in new[] { 1, 2, 4, 8, 16, 32, 60, 60 })
        {
            recall.Remember(day);
            Assert.Equal(expected, recall.Interval);
            Assert.False(recall.IsDue(day));
            // Une répétition le même jour ne repousse pas la date.
            recall.Remember(day);
            Assert.Equal(expected, recall.Interval);
            day = recall.DueOn!.Value;
            Assert.True(recall.IsDue(day));
        }
        Assert.Equal(Recall.Max, recall.Score);
        recall.Forget(day);
        Assert.True(recall.IsDue(day));
        recall.Remember(day);
        Assert.Equal(1, recall.Interval);
    }

    [Fact]
    public async Task Verbs_from_an_older_save_are_due_until_mastered()
    {
        await Set(p =>
        {
            p.Mastery["go"] = new() { Score = 3, Correct = 3 };
            p.Mastery["eat"] = new() { Score = 5, Correct = 5 };
        });
        Assert.Equal(1, (await _world.Player.GetAsync(Ct)).DueVerbs);
        var review = await _world.Quiz.StartAsync(new StartQuizRequest("review", "E", null), Ct);
        Assert.Equal((1, "go"), (review.Total, _world.Sessions.Find(review.SessionId)!.Current.Verb.Id));
    }

    [Fact]
    public void Due_verbs_and_weak_tenses_come_first()
    {
        var player = new Player();
        var today = _world.Progression.Today;
        var verbs = _world.Data.Verbs.Where(v => v.Rank == "E").ToList();
        foreach (var v in verbs) player.Mastery[v.Id] = new() { Score = 3, Interval = 9, DueOn = today.AddDays(9) };
        foreach (var v in verbs.Take(10)) player.Mastery[v.Id].DueOn = today;
        var due = Enumerable.Range(0, 400).Count(_ => player.Mastery[_world.Questions.Create(player, "en-fr", _world.Data.Ranks[0], null, [], 0).Verb.Id].IsDue(today));
        Assert.InRange(due, 130, 260);

        var tenses = _world.Questions.TensesUpTo("E");
        foreach (var t in tenses) player.Skills[t.Id] = new() { Correct = 30 };
        player.Skills[tenses[0].Id] = new() { Wrong = 30 };
        var weak = Enumerable.Range(0, 400).Count(_ => _world.Questions.Create(player, "conjugation", _world.Data.Ranks[0], null, [], 0).Tense == tenses[0]);
        Assert.True(weak > 400 * 1.5 / tenses.Count, $"{weak} / 400, {tenses.Count} temps");
    }

    [Fact]
    public void Every_example_can_become_a_dictation()
    {
        foreach (var verb in _world.Data.Verbs)
        {
            var (gap, accepted) = QuestionFactory.Gap(verb);
            Assert.Equal(1, gap.Split("___").Length - 1);
            Assert.Equal(verb.Example, gap.Replace("___", accepted[0]), ignoreCase: true);
        }
        Assert.Equal("He ___ me a book.", QuestionFactory.Gap(_world.Data.Verbs.Single(v => v.Id == "give")).Gap);
    }

    [Fact]
    public void Dictation_explains_the_form_that_was_heard()
    {
        var give = _world.Data.Verbs.Single(v => v.Id == "give");
        var q = new Question(0, QuizModes.Dictation, InputKinds.Text, give, "", "", [["gave"]], [], 0);
        var explanation = new MistakeExplainer(_world.Data).Explain(q, ["give"]);
        Assert.Contains("la base verbale", explanation.Mistake);
        Assert.Contains("« gave » est le prétérit de to give.", explanation.Rules);
    }

    [Fact]
    public async Task Skills_are_counted_by_exercise_and_by_tense()
    {
        var quiz = await _world.Quiz.StartAsync(new StartQuizRequest("conjugation", "E", "present-simple"), Ct);
        await _world.Quiz.AnswerAsync(quiz.SessionId, new AnswerRequest(0, ["zzz"]), Ct);
        await _world.Quiz.AnswerAsync(quiz.SessionId, new AnswerRequest(1, [_world.Sessions.Find(quiz.SessionId)!.Current.Accepted[0][0]]), Ct);
        var skill = (await _world.Player.GetAsync(Ct)).Skills.Single(s => s.TenseId == "present-simple");
        Assert.Equal((1, 2), (skill.Correct, skill.Total));
    }

    [Fact]
    public async Task An_interrupted_fight_can_be_resumed()
    {
        var quiz = await _world.Quiz.StartAsync(new StartQuizRequest("conjugation", "E", "present-simple"), Ct);
        await _world.Quiz.AnswerAsync(quiz.SessionId, new AnswerRequest(0, ["zzz"]), Ct);
        var resumed = await _world.Quiz.ResumeAsync(quiz.SessionId, Ct);
        Assert.Equal((1, quiz.MaxHp - 1, 1, "present-simple"), (resumed.Answered, resumed.Hp, resumed.Question.Index, resumed.TenseId));
        await _world.Quiz.AbandonAsync(quiz.SessionId, Ct);
        await Assert.ThrowsAsync<NotFoundException>(() => _world.Quiz.ResumeAsync(quiz.SessionId, Ct));
    }

    [Fact]
    public async Task Several_stat_points_can_be_spent_at_once()
    {
        await Set(p => p.StatPoints = 7);
        Assert.Equal(2, (await _world.Player.SpendStatPointsAsync("strength", 5, Ct)).StatPoints);
        await Assert.ThrowsAsync<ConflictException>(() => _world.Player.SpendStatPointsAsync("strength", 5, Ct));
    }

    [Fact]
    public async Task Reading_does_not_rewrite_the_save()
    {
        await _world.Player.AwakenAsync("Test", Ct);
        File.SetLastWriteTimeUtc(SaveFile, new DateTime(2020, 1, 1));
        await _world.Player.GetAsync(Ct);
        Assert.Equal(2020, File.GetLastWriteTimeUtc(SaveFile).Year);
    }

    [Fact]
    public async Task A_damaged_save_is_replaced_by_the_latest_copy()
    {
        await _world.Player.AwakenAsync("Test", Ct);
        for (var i = 0; i < 10; i++)
        {
            _world.Clock.Now = _world.Clock.Now.AddDays(1);
            await Set(p => p.Gold += 10);
        }
        Assert.Equal(7, Directory.GetFiles(Path.Combine(_world.Folder, "save", "copies")).Length);

        await File.WriteAllTextAsync(SaveFile, "{ \"name\": \"Te");
        var player = await _world.Player.GetAsync(Ct);
        Assert.Equal(("Test", 90), (player.Name, player.Gold));
        Assert.Contains("restauré", player.Notice);
        Assert.True(File.Exists(Path.Combine(_world.Folder, "save", "player.damaged.json")));
    }

    [Fact]
    public async Task A_broken_data_file_keeps_the_last_good_version()
    {
        var count = _world.Data.Verbs.Count;
        await File.WriteAllTextAsync(Path.Combine(_world.Folder, "verbs.json"), "[ {");
        await Task.Delay(1100);
        Assert.Equal(count, _world.Data.Verbs.Count);
    }
}
