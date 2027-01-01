using System.Globalization;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Mappings;

public static class PlayerMappings
{
    public static PlayerDto ToDto(this Player p, IGameDataRepository data, Progression progression, QuestionFactory questions)
    {
        var rankIndex = questions.RankIndex(p.Rank);
        var rank = data.Ranks[rankIndex];
        var quest = data.Quest;
        var week = Enumerable.Range(0, 7).Select(i => progression.Today.AddDays(i - 6).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .Select(day => new DayXpDto(day, p.XpHistory.GetValueOrDefault(day))).ToList();

        return new PlayerDto(
            p.Name, p.Level, p.Xp, Progression.XpForNext(p.Level), p.TotalXp, p.Rank, p.Title,
            data.Achievements.Where(a => p.Achievements.ContainsKey(a.Id)).Select(a => a.Title).ToList(),
            p.Gold, p.StatPoints, p.Stats, p.Inventory, p.DoubleXpArmed, p.Streak, p.BestStreak,
            Progression.MaxHp(p), Progression.Hints(p), p.Notice,
            new QuestDto(quest.Name,
                quest.Goals.Select(g => new GoalDto(g.Id, g.Name, Math.Min(g.Target, p.Daily.Progress.GetValueOrDefault(g.Id)), g.Target)).ToList(),
                p.Daily.Completed, progression.SecondsLeftToday, quest.Reward.Xp, quest.Reward.Gold, quest.Reward.StatPoints),
            p.Count("correct"), p.Count("wrong"), p.Count("gates"), p.DefeatedBosses.Count, p.Count("bestCombo"),
            p.Shadows, data.Verbs.Count, questions.DueVerbs(p).Count,
            p.Words.Values.Count(w => w.IsDue(progression.Today)),
            new ExamDto(rank.Id, rank.BossName, rank.ExamLevel, p.Level >= rank.ExamLevel,
                rankIndex + 1 < data.Ranks.Count ? data.Ranks[rankIndex + 1].Id : null, progression.ExamPassed(p)),
            p.Chests.Values.Sum(), p.LastGiftOn != progression.Today, week, Skills(p, questions.TensesUpTo(p.Rank)),
            data.Achievements.Select(a => new AchievementDto(a.Id, a.Name, a.Description, a.Title, a.Gold,
                Math.Min(a.Threshold, Progression.Metric(p, a.Metric)), a.Threshold, p.Achievements.ContainsKey(a.Id))).ToList());
    }

    public static QuestionDto ToDto(this Question q, Player p) => new(
        q.Index, q.Type, q.Input, q.Prompt, q.Instruction,
        // Pour les autres exercices sur les temps, le nom du temps donnerait la réponse.
        q.Type == QuizModes.Conjugation ? q.Tense?.Name : null, q.Type == QuizModes.Conjugation ? q.Tense?.NameFr : null, q.Form, q.Subject, q.Formula,
        q.Choices, q.Seconds, p.Mastery.GetValueOrDefault(q.Verb.Id)?.Score ?? 0, q.Speech,
        q.Group.Select(v => v.Base).ToList(), q.Golden, q.Type == QuizModes.Mime ? q.Verb.Id : null);

    private static List<SkillDto> Skills(Player p, IReadOnlyList<Tense> tenses)
    {
        (string Id, string? TenseId, string Name)[] all =
        [
            (QuizModes.EnFr, null, "Anglais → Français"), (QuizModes.FrEn, null, "Français → Anglais"),
            (QuizModes.Irregular, null, "Verbes irréguliers"), (QuizModes.Dictation, null, "Dictée"),
            (QuizModes.Listen, null, "Écoute éclair"), (QuizModes.Truth, null, "Vrai ou faux"), (QuizModes.Pairs, null, "Paires"),
            (QuizModes.Letters, null, "Lettres mêlées"), (QuizModes.Mime, null, "Mime"), (QuizModes.Order, null, "Phrase en désordre"),
            .. tenses.Select(t => (t.Id, (string?)t.Id, t.Name))
        ];
        return all.Select(s =>
        {
            var record = p.Skills.GetValueOrDefault(s.Id) ?? new SkillRecord();
            return new SkillDto(s.Id, s.TenseId, s.Name, record.Correct, record.Correct + record.Wrong);
        }).ToList();
    }
}
