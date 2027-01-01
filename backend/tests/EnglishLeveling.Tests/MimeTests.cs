using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

/// <summary>Mime : une action animée, le joueur trouve le verbe.</summary>
public sealed class MimeTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    [Fact]
    public void Every_mimed_verb_has_a_scene_and_every_scene_a_verb()
    {
        var file = File.ReadAllText(Path.Combine(Path.GetDirectoryName(Here())!, "..", "..", "..", "frontend", "src", "app", "three", "mimes.ts"));
        var scenes = Regex.Matches(file, @"^  (\w+): \{ seconds", RegexOptions.Multiline).Select(m => m.Groups[1].Value).Order();
        Assert.Equal(_world.Data.Verbs.Where(v => v.Mime is not null).Select(v => v.Id).Order(), scenes);
    }

    [Fact]
    public void Only_mimed_verbs_are_asked_and_lookalikes_are_never_traps()
    {
        for (var i = 0; i < 600; i++)
        {
            var q = _world.Questions.Create(new Player(), QuizModes.Mime, _world.Data.Ranks[i % 6], null, [], i);
            Assert.NotNull(q.Verb.Mime);
            if (q.Input != InputKinds.Choice) continue;
            Assert.Equal(4, q.Choices.Distinct().Count());
            Assert.Equal(q.Verb.Base, Assert.Single(q.Choices, q.Accepted[0].Contains));
        }
    }

    [Fact]
    public async Task Every_accepted_verb_is_right_and_a_lookalike_names_the_verb_to_learn()
    {
        foreach (var verb in _world.Data.Verbs.Where(v => v.Mime is not null))
            foreach (var word in verb.Mime!.Prepend(verb.Base))
            {
                var id = await Start(verb);
                var answer = await _world.Quiz.AnswerAsync(id, new AnswerRequest(0, [word]), Ct);
                Assert.True(answer.Correct, $"{verb.Base} <- {word}");
                if (word == verb.Base) Assert.Null(answer.Note);
                else Assert.Contains(verb.Base, answer.Note);
            }
    }

    [Fact]
    public async Task A_wrong_verb_costs_a_life_and_the_scene_is_sent_only_for_mimes()
    {
        var id = await Start(_world.Data.Verbs.First(v => v.Id == "leap"));
        var answer = await _world.Quiz.AnswerAsync(id, new AnswerRequest(0, ["sleep"]), Ct);
        Assert.False(answer.Correct);
        Assert.Contains("dormir", answer.Explanation!.Mistake);
        Assert.NotNull(answer.Next!.Scene);
        var other = await _world.Quiz.StartAsync(new StartQuizRequest(QuizModes.EnFr, "E", null), Ct);
        Assert.Null(other.Question.Scene);
    }

    private static string Here([CallerFilePath] string path = "") => path;

    private async Task<Guid> Start(Verb verb)
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest(QuizModes.Mime, "E", null), Ct);
        _world.Sessions.Find(state.SessionId)!.Current = new Question(0, QuizModes.Mime, InputKinds.Text, verb, "", "", [[verb.Base, .. verb.Mime!]], [], 0);
        return state.SessionId;
    }
}
