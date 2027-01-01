using EnglishLeveling.Domain;

namespace EnglishLeveling.Tests;

/// <summary>Le parcours de français offre la même chose que celui d'anglais, et chaque unité se joue jusqu'au bout.</summary>
public sealed class FrenchCourseTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new(language: Learning.French);
    public void Dispose() => _world.Dispose();

    [Fact]
    public void Both_languages_offer_the_same_game()
    {
        var french = Shape();
        Learning.Current = Learning.English;
        Assert.Equal(Shape(), french);

        string Shape() => string.Join('\n', _world.Data.Courses.SelectMany(c => c.Units.Select(u =>
                $"{c.Rank} {u.Id} {u.Kind} {u.Words.Count} {string.Join(',', u.Groups.Select(g => $"{g.Part}:{g.Questions.Count}"))}"))
            .Concat(_world.Data.Cards.GroupBy(c => c.Rarity).Select(g => $"{g.Key} {g.Count()}"))
            .Concat(_world.Data.Tenses.GroupBy(t => t.Rank).Select(g => $"{g.Key} {g.Count()}"))
            .Concat(_world.Data.Achievements.Select(a => $"{a.Id} {a.Metric} {a.Threshold} {a.Gold}"))
            .Concat(_world.Data.Ranks.Select(r => $"{r.Id} {r.ExamLevel} {r.Xp} {r.BossHp}"))
            .Concat(_world.Data.Contracts.Select(c => $"{c.Id} {c.Metric} {c.Target} {c.Mode}"))
            .Concat(_world.Data.Items.Select(i => $"{i.Id} {i.Price}")).Concat(_world.Data.Chests.Select(c => $"{c.Id} {c.Price}"))
            .Concat(_world.Data.Quest.Goals.Select(g => $"{g.Id} {g.Target}")));
    }

    [Fact]
    public void Every_exercise_is_well_formed()
    {
        foreach (var unit in _world.Data.Courses.SelectMany(c => c.Units))
        {
            Assert.Equal(unit.Words.Count, unit.Words.Select(w => w.Meaning).Distinct().Count());
            foreach (var group in unit.Groups)
            {
                Assert.Equal(group.Part is 3 or 4, group.Audio.Count > 0);
                Assert.All(group.Audio, a => Assert.Contains(a.Voice, new[] { "W", "W2", "M" }));
                Assert.Equal(group.Part is 6 or 7, group.Passage is not null);
                foreach (var q in group.Questions)
                {
                    Assert.Equal(group.Part == 2 ? 3 : 4, q.Choices.Distinct().Count());
                    Assert.True(q.Why.Length > 10, $"{unit.Id} {q.Prompt}");
                    if (group.Part == 5) Assert.Single(System.Text.RegularExpressions.Regex.Matches(q.Prompt, "___"));
                    if (group.Part == 6) Assert.Contains(q.Prompt, group.Passage);
                }
            }
        }
    }

    [Fact]
    public async Task Every_unit_and_special_training_can_be_completed()
    {
        foreach (var id in _world.Data.Courses.SelectMany(c => c.Units).Select(u => u.Id).Concat(["words", "placement", "simulation"]))
        {
            var state = await _world.Courses.StartAsync(id, Ct);
            foreach (var q in _world.Trainings.Find(state.SessionId)!.Questions.ToList()) _world.Courses.Answer(state.SessionId, new(q.Index, q.Right));
            var result = await _world.Courses.FinishAsync(state.SessionId, Ct);
            Assert.True(result is { Passed: true, Percent: 100, Xp: > 0 }, id);
        }
    }
}
