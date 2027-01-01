using EnglishLeveling.Application.Dtos.Courses;
using EnglishLeveling.Application.Exceptions;

namespace EnglishLeveling.Tests;

public sealed class CourseTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly TestWorld _world = new();
    public void Dispose() => _world.Dispose();

    private async Task<TrainingResultDto> Play(string unitId, int mistakes = 0)
    {
        var state = await _world.Courses.StartAsync(unitId, Ct);
        foreach (var q in _world.Trainings.Find(state.SessionId)!.Questions.ToList())
            _world.Courses.Answer(state.SessionId, new(q.Index, mistakes-- > 0 ? (q.Right + 1) % q.Choices.Count : q.Right));
        return await _world.Courses.FinishAsync(state.SessionId, Ct);
    }

    [Fact]
    public void Every_rank_has_a_complete_course()
    {
        Assert.Equal(_world.Data.Ranks.Select(r => r.Id), _world.Data.Courses.Select(c => c.Rank));
        foreach (var course in _world.Data.Courses)
        {
            Assert.Equal(["strategy", "grammar", "vocabulary", "listening", "reading", "exam"], course.Units.Select(u => u.Kind).Distinct());
            var parts = course.Units.Where(u => u.Kind != "exam").SelectMany(u => u.Groups).Select(g => g.Part).Where(p => p > 0).Distinct().Order();
            Assert.Equal([2, 3, 4, 5, 6, 7], parts);
        }
    }

    [Fact]
    public void Every_exercise_is_well_formed()
    {
        var units = _world.Data.Courses.SelectMany(c => c.Units).ToList();
        Assert.Equal(units.Count, units.Select(u => u.Id).Distinct().Count());
        foreach (var unit in units)
        {
            Assert.True(unit.Words.Count > 0 || unit.Groups.Count > 0, unit.Id);
            Assert.Equal(unit.Words.Count, unit.Words.Select(w => w.Meaning).Distinct().Count());
            foreach (var group in unit.Groups)
            {
                Assert.Equal(group.Part is 3 or 4, group.Audio.Count > 0);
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
    public async Task Every_unit_can_be_completed()
    {
        foreach (var unit in _world.Data.Courses.SelectMany(c => c.Units))
        {
            var result = await Play(unit.Id);
            Assert.True(result.Passed && result.FirstPass && result.Percent == 100 && result.Xp > 0 && result.Gold > 0, unit.Id);
            Assert.Empty(result.Corrections);
        }
        var courses = await _world.Courses.GetCoursesAsync(Ct);
        Assert.All(courses.Courses, c => Assert.Equal(c.Units.Count, c.Done));
        Assert.Equal(0, courses.Mistakes);
    }

    [Fact]
    public async Task Mistakes_come_back_in_review_until_answered_right()
    {
        await Assert.ThrowsAsync<ConflictException>(() => _world.Courses.StartAsync("review", Ct));
        var failed = await Play("e-part7", mistakes: 2);
        Assert.False(failed.Passed);
        Assert.Equal(2, failed.Corrections.Count);
        await Play("e-office", mistakes: 1);

        var review = await _world.Courses.StartAsync("review", Ct);
        Assert.Equal(3, review.Total);
        Assert.Contains(review.Groups, g => g.Passage is not null);
        Assert.True((await Play("review")).Passed);
        Assert.Equal(0, (await _world.Courses.GetCoursesAsync(Ct)).Mistakes);
    }

    [Fact]
    public async Task Training_corrects_at_once_but_an_exam_reveals_nothing()
    {
        var training = await _world.Courses.StartAsync("e-present", Ct);
        var feedback = _world.Courses.Answer(training.SessionId, new(0, 0));
        Assert.NotNull(feedback.Why);
        Assert.Throws<ConflictException>(() => _world.Courses.Answer(training.SessionId, new(0, 1)));

        var exam = await _world.Courses.StartAsync("e-exam", Ct);
        Assert.True(exam.Seconds > 300);
        Assert.Equal(new TrainingFeedbackDto(null, null, null), _world.Courses.Answer(exam.SessionId, new(0, 0)));
        _world.Courses.Answer(exam.SessionId, new(0, 1));
        var result = await _world.Courses.FinishAsync(exam.SessionId, Ct);
        Assert.True(result.Corrections.Count >= result.Total - 1);
        await Assert.ThrowsAsync<NotFoundException>(() => _world.Courses.FinishAsync(exam.SessionId, Ct));
    }

    [Fact]
    public async Task Daily_words_mix_due_words_with_new_ones()
    {
        var first = await _world.Courses.StartAsync("words", Ct);
        Assert.Equal(12, first.Total);
        var keys = _world.Trainings.Find(first.SessionId)!.Questions.Select(q => q.Key).ToList();
        foreach (var q in _world.Trainings.Find(first.SessionId)!.Questions.ToList()) _world.Courses.Answer(first.SessionId, new(q.Index, q.Right));
        await _world.Courses.FinishAsync(first.SessionId, Ct);
        Assert.Equal((0, 12), await Known());

        var second = await _world.Courses.StartAsync("words", Ct);
        Assert.Empty(_world.Trainings.Find(second.SessionId)!.Questions.Select(q => q.Key).Intersect(keys));

        _world.Clock.Now = _world.Clock.Now.AddDays(1);
        Assert.Equal((12, 12), await Known());
        var third = await _world.Courses.StartAsync("words", Ct);
        Assert.Equal(keys.Order(), _world.Trainings.Find(third.SessionId)!.Questions.Select(q => q.Key).Order());

        async Task<(int, int)> Known()
        {
            var c = await _world.Courses.GetCoursesAsync(Ct);
            return (c.DueWords, c.KnownWords);
        }
    }

    [Fact]
    public async Task Placement_test_suggests_a_course_without_filling_the_review()
    {
        var test = await _world.Courses.StartAsync("placement", Ct);
        Assert.Equal(24, test.Total);
        Assert.True(test.Seconds > 0);
        var cd = _world.Data.Courses.Take(2).SelectMany(c => c.Units).Select(u => u.Id).ToHashSet();
        foreach (var q in _world.Trainings.Find(test.SessionId)!.Questions.Where(q => cd.Contains(q.Key.Split(':')[0])).ToList())
            _world.Courses.Answer(test.SessionId, new(q.Index, q.Right));
        Assert.Equal("C", (await _world.Courses.FinishAsync(test.SessionId, Ct)).Suggested);
        var courses = await _world.Courses.GetCoursesAsync(Ct);
        Assert.Equal(("C", true, 0), (courses.Suggested, courses.Placed, courses.Mistakes));
    }

    [Fact]
    public async Task Simulation_follows_the_exam_and_keeps_its_scores()
    {
        var test = await _world.Courses.StartAsync("simulation", Ct);
        Assert.Equal([2, 3, 4, 5, 6, 7], test.Groups.Select(g => g.Part).Distinct());
        Assert.InRange(test.Total, 45, 60);
        var questions = _world.Trainings.Find(test.SessionId)!.Questions.ToList();
        Assert.Equal(questions.Count, questions.Select(q => q.Key).Distinct().Count());
        foreach (var q in questions.Where(q => q.Part <= 4)) _world.Courses.Answer(test.SessionId, new(q.Index, q.Right));
        await _world.Courses.FinishAsync(test.SessionId, Ct);
        var score = Assert.Single((await _world.Courses.GetCoursesAsync(Ct)).Simulations);
        Assert.Equal((100, 0), (score.Listening, score.Reading));
    }

    [Fact]
    public async Task An_interrupted_training_can_be_resumed()
    {
        var exam = await _world.Courses.StartAsync("e-exam", Ct);
        _world.Courses.Answer(exam.SessionId, new(0, 1));
        _world.Clock.Now = _world.Clock.Now.AddSeconds(100);
        var resumed = _world.Courses.Resume(exam.SessionId);
        Assert.Equal(exam.Seconds - 100, resumed.Seconds);
        Assert.Equal(new SavedAnswerDto(0, 1, new(null, null, null)), Assert.Single(resumed.Answers));

        var training = await _world.Courses.StartAsync("e-present", Ct);
        var feedback = _world.Courses.Answer(training.SessionId, new(0, 1));
        Assert.Equal(new SavedAnswerDto(0, 1, feedback), Assert.Single(_world.Courses.Resume(training.SessionId).Answers));
    }

    [Fact]
    public async Task Repeating_a_unit_gives_half_the_xp_and_no_gold()
    {
        var first = await Play("e-present");
        var second = await Play("e-present");
        Assert.Equal((first.Xp / 2, 0, false), (second.Xp, second.Gold, second.FirstPass));
    }
}
