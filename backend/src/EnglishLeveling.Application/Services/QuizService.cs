using System.Text.RegularExpressions;
using EnglishLeveling.Application.Dtos.Codex;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Mappings;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

public sealed partial class QuizService(
    IPlayerRepository players, IQuizSessionRepository sessions, IGameDataRepository data,
    Progression progression, QuestionFactory questions, Random random) : IQuizService
{
    private const int ReviewLength = 10;
    private const int CriticalCombo = 5;
    private const int GoldenFactor = 3;
    private const int RushSeconds = 60;
    /// <summary>L'horloge de l'appareil peut avancer un peu, et la dernière réponse mettre un instant à arriver.</summary>
    private const double RushTolerance = 2;
    /// <summary>La tour devient plus dure tous les cinq étages et offre un coffre tous les dix.</summary>
    private const int FloorsPerRank = 5;
    private const int FloorsPerChest = 10;
    private const double LuckyChest = 0.25;
    private const int DrillLength = 10;

    public Task<IReadOnlyList<GateDto>> GetGatesAsync(CancellationToken ct) => players.UpdateAsync<IReadOnlyList<GateDto>>(p =>
        data.Ranks.Select((r, i) =>
        {
            var unlocked = i <= questions.RankIndex(p.Rank);
            return new GateDto(r.Id, r.Label, r.GateName, unlocked, r.Questions, r.Seconds, r.Xp, r.Gold,
                data.Verbs.Count(v => v.Rank == r.Id), r.BossName, r.BossHp, r.ExamLevel,
                unlocked && p.Level >= r.ExamLevel, p.DefeatedBosses.Contains(r.Id),
                questions.TensesUpTo(r.Id).Select(t => new GateTenseDto(t.Id, t.Name, t.LocalName)).ToList());
        }).ToList(), ct);

    public Task<QuizStateDto> StartAsync(StartQuizRequest request, CancellationToken ct) => players.UpdateAsync(p =>
    {
        progression.RollDay(p);
        var rank = data.Ranks.FirstOrDefault(r => r.Id == request.Rank) ?? throw new NotFoundException(T("Rang inconnu.", "Unknown rank."));
        // Le Grimoire est ouvert à tous : un temps d'un rang supérieur se travaille aussi, avec les gains du rang du joueur.
        if (request.Mode == QuizModes.Drill)
            rank = data.Ranks[Math.Min(questions.RankIndex(questions.FindTense(request.TenseId).Rank), questions.RankIndex(p.Rank))];
        if (questions.RankIndex(rank.Id) > questions.RankIndex(p.Rank)) throw new ConflictException(T("Ce portail est encore scellé.", "This gate is still sealed."));
        if (request.Mode == QuizModes.Boss && p.Level < rank.ExamLevel)
            throw new ConflictException(T($"Atteins le niveau {rank.ExamLevel} pour affronter ce boss.", $"Reach level {rank.ExamLevel} to face this boss."));

        var total = rank.Questions;
        if (request.Mode == QuizModes.Review)
        {
            total = Math.Min(ReviewLength, questions.DueVerbs(p).Count);
            if (total == 0) throw new ConflictException(T("Rien à réviser pour l'instant : reviens demain.", "Nothing to review for now: come back tomorrow."));
        }

        if (request.Mode == QuizModes.Drill)
        {
            var progress = TenseDrill.Progress(p, questions.FindTense(request.TenseId), data.Verbs);
            var left = progress.Total - progress.Done;
            total = left == 0 ? DrillLength : Math.Min(DrillLength, left);
        }

        var tenseId = request.Mode is QuizModes.Conjugation or QuizModes.Drill ? request.TenseId : null;
        var endless = request.Mode is QuizModes.Rush or QuizModes.Tower;
        if (endless) total = 0;
        var hp = Progression.MaxHp(p);
        var session = new QuizSession
        {
            Mode = request.Mode, Rank = rank, TenseId = tenseId, Total = total, MaxHp = hp, Hp = hp,
            Hints = Progression.Hints(p), DoubleXp = p.DoubleXpArmed, BossHp = request.Mode == QuizModes.Boss ? rank.BossHp : 0,
            Audio = request.Audio, EndsAt = request.Mode == QuizModes.Rush ? progression.Now.AddSeconds(RushSeconds) : null,
            Current = questions.Create(p, request.Mode, request.Mode == QuizModes.Tower ? data.Ranks[0] : rank, tenseId, [], 0, null, request.Audio)
        };
        p.DoubleXpArmed = false;
        sessions.Add(session);
        return State(session, p);
    }, ct);

    public Task<QuizStateDto> ResumeAsync(Guid sessionId, CancellationToken ct) => players.UpdateAsync(p => State(Find(sessionId), p), ct);

    public Task<AnswerResultDto> AnswerAsync(Guid sessionId, AnswerRequest request, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var s = Find(sessionId);
        var q = s.Current;
        if (request.Index != q.Index) throw new ConflictException(T("Cette question a déjà reçu une réponse.", "This question has already been answered."));
        progression.RollDay(p);

        var events = new List<GameEventDto>();
        var chests = new Dictionary<string, int>(p.Chests);
        if (TimeIsUp(s, request)) return RanOut(p, s, q, events, chests);

        var check = request.TimedOut ? new CheckResult(false, T("Temps écoulé", "Time's up")) : Check(q, request.Answers);
        var mastery = Mastery(p, q.Verb);
        // Seul un verbe déjà vu dont la date de révision est arrivée compte pour le contrat « révision ».
        var due = mastery.Correct + mastery.Wrong > 0 && mastery.IsDue(progression.Today);
        p.Practice(q.Tense?.Id ?? q.Type, check.Correct);
        s.Answered++;
        s.Used.Add(q.Verb);
        s.Used.AddRange(q.Group.Where(v => v != q.Verb));
        MarkVerbs(p, q, check.Correct, request, events);
        MarkDrill(p, q, check.Correct, events);

        int xp = 0, damage = 0;
        var critical = false;
        if (check.Correct)
        {
            s.Combo++;
            s.CorrectCount++;
            s.BestCombo = Math.Max(s.BestCombo, s.Combo);
            critical = s.Combo >= CriticalCombo;
            xp = AnswerXp(p, s, q);
            s.XpTotal += xp;
            if (s.IsBoss)
            {
                damage = critical ? 2 : 1;
                s.BossHp = Math.Max(0, s.BossHp - damage);
            }

            p.Increment("correct");
            if (Goal(q.Type) == QuizModes.Conjugation) p.Increment("conjugation");
            p.Counters["bestCombo"] = Math.Max(p.Count("bestCombo"), s.BestCombo);
            progression.AddXp(p, xp, events);
            progression.AdvanceQuest(p, Goal(q.Type), events);
            progression.Track(p, "correct", events);
            progression.Track(p, q.Type, events);
            progression.Track(p, "combo", events, s.Combo, best: true);
            if (due) progression.Track(p, "due", events);
            if (q.Golden)
            {
                p.Increment("golden");
                progression.Track(p, "golden", events);
            }
            if (s.Mode == QuizModes.Tower && s.CorrectCount % FloorsPerChest == 0) Progression.GiveChest(p, Chests.Common);
        }
        else
        {
            s.Combo = 0;
            if (!s.IsDrill) s.Hp--;
            p.Increment("wrong");
            s.Mistakes.Add((PromptText(q), request.TimedOut ? "" : GivenText(q, request.Answers), ExpectedText(q)));
        }

        QuizResultDto? result = null;
        QuestionDto? next = null;
        var won = s.IsBoss ? s.BossHp == 0 : !s.IsEndless && s.Hp > 0 && s.Answered >= s.Total;
        if (won || s.Hp <= 0)
        {
            // Un entraînement bâclé garde son XP, mais ne rapporte ni bonus ni coffre.
            result = Finish(p, s, won && !(s.IsDrill && s.CorrectCount * 2 < s.Answered), events);
            sessions.Remove(s.Id);
        }
        else
        {
            s.Current = questions.Create(p, s.Mode, RankAt(s, p), s.TenseId, s.Used, q.Index + 1, q.Type, s.Audio);
            next = s.Current.ToDto(p);
        }
        progression.CheckAchievements(p, events);
        result = WithChests(p, s, chests, result);

        return new AnswerResultDto(check.Correct, check.Note, q.Accepted.Select((_, i) => ExpectedField(q, i)).ToList(), q.Verb.Base,
            string.Join(", ", q.Verb.Meanings), q.Verb.Example,
            !check.Correct ? null : q.Case is null ? ExampleMaker.Create(q.Verb, data.Tenses, random) : ExampleMaker.Create(q.Verb, q.Tense!, q.Verb.Actor is null ? q.Subject! : Conjugator.ActorSubject),
            check.Correct ? null : new MistakeExplainer(data).Explain(q, request.TimedOut ? [] : request.Answers),
            xp, s.Combo, critical, damage, s.Hp, s.BossHp, mastery.Score, events, next, result, DrillOf(p, s));
    }, ct);

    public Task<HintDto> UseHintAsync(Guid sessionId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var s = Find(sessionId);
        if (s.IsDrill) throw new ConflictException(T("Pas d'indice à l'entraînement : la phrase doit venir de toi.", "No hints in training: the sentence has to come from you."));
        if (s.Hints > 0) s.Hints--;
        else if (Owned(p, "scroll") > 0) p.Inventory["scroll"]--;
        else throw new ConflictException(T("Plus aucun indice.", "No hints left."));

        var q = s.Current;
        if (q.Input == InputKinds.Choice)
        {
            if (q.Type == QuizModes.Truth) return new HintDto(q.Verb.Example, [], TotalHints(s, p));
            var wrong = q.Choices.Where(c => !q.Accepted[0].Contains(c)).ToArray();
            random.Shuffle(wrong);
            return new HintDto(T("Deux mauvaises réponses éliminées", "Two wrong answers removed"), wrong.Take(2).ToList(), TotalHints(s, p));
        }
        if (q.Type == QuizModes.Pairs) return new HintDto($"{q.Group[0].Base} = {q.Accepted[0][0]}", [], TotalHints(s, p));
        return new HintDto(string.Join("  /  ", q.Accepted.Select(a => Mask(a[0]))), [], TotalHints(s, p));
    }, ct);

    public Task<PotionDto> UsePotionAsync(Guid sessionId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var s = Find(sessionId);
        if (s.Hp >= s.MaxHp) throw new ConflictException(T("Tes PV sont déjà au maximum.", "Your HP is already full."));
        if (Owned(p, "potion") == 0) throw new ConflictException(T("Tu n'as plus de potion.", "You have no potions left."));
        p.Inventory["potion"]--;
        s.Hp++;
        return new PotionDto(s.Hp, Owned(p, "potion"));
    }, ct);

    /// <summary>Quitter la tour garde tout ce qui a été gagné : s'arrêter ne coûte jamais rien.</summary>
    public Task<RetreatDto> RetreatAsync(Guid sessionId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var s = Find(sessionId);
        if (!s.IsEndless) throw new ConflictException(T("Ce combat doit être mené jusqu'au bout.", "This fight must be fought to the end."));
        progression.RollDay(p);
        var events = new List<GameEventDto>();
        var chests = new Dictionary<string, int>(p.Chests);
        var result = Finish(p, s, false, events);
        sessions.Remove(s.Id);
        progression.CheckAchievements(p, events);
        return new RetreatDto(WithChests(p, s, chests, result)!, events);
    }, ct);

    public Task AbandonAsync(Guid sessionId, CancellationToken ct)
    {
        sessions.Remove(sessionId);
        return Task.CompletedTask;
    }

    private QuizResultDto Finish(Player p, QuizSession s, bool won, List<GameEventDto> events)
    {
        if (s.IsEndless) return FinishEndless(p, s, events);
        int bonus = 0, gold = 0;
        string? loot = null;
        if (won)
        {
            var accuracy = (double)s.CorrectCount / s.Answered;
            var size = s.IsBoss ? 2.0 : (double)s.Total / s.Rank.Questions;
            bonus = (int)Math.Round(s.Rank.Xp * s.Rank.Questions * 0.5 * accuracy * size * Progression.XpFactor(p) * (s.DoubleXp ? 2 : 1));
            gold = (int)Math.Round(s.Rank.Gold * accuracy * (s.IsBoss ? 3 : size) * Progression.GoldFactor(p));
            p.Gold += gold;
            if (s.IsBoss || random.NextDouble() < Progression.LootChance(p)) loot = progression.DropItem(p).Name;
            p.Increment("gates");
            var perfect = s.CorrectCount == s.Answered;
            if (perfect)
            {
                p.Increment("perfect");
                progression.Track(p, "perfect", events);
            }
            if (s.IsBoss) Progression.GiveChest(p, Chests.Epic);
            else if (s.Total >= data.Ranks[0].Questions && (perfect || random.NextDouble() < LuckyChest)) Progression.GiveChest(p, Chests.Common);
            progression.AddXp(p, bonus, events);
            if (s.IsBoss) DefeatBoss(p, s.Rank, events);
            progression.AdvanceQuest(p, "gates", events);
        }
        return Result(s, won, bonus, gold, loot, false);
    }

    /// <summary>Course et tour : la récompense suit le score, que l'on tombe ou que l'on s'arrête.</summary>
    private QuizResultDto FinishEndless(Player p, QuizSession s, List<GameEventDto> events)
    {
        var score = s.CorrectCount;
        var counter = s.Mode + "Best";
        var record = score > p.Count(counter);
        if (record) p.Counters[counter] = score;
        progression.Track(p, s.Mode, events, score, best: true);

        var gold = (int)Math.Round((double)s.Rank.Gold * score / s.Rank.Questions * Progression.GoldFactor(p) * (s.Mode == QuizModes.Rush ? 0.5 : 1));
        p.Gold += gold;
        // Un portail compte pour la quête dès qu'on a répondu juste autant de fois que dans un vrai portail.
        var success = score >= s.Rank.Questions;
        if (success)
        {
            p.Increment("gates");
            progression.AdvanceQuest(p, "gates", events);
        }
        if (s.Mode == QuizModes.Rush && score >= 25) Progression.GiveChest(p, Chests.Rare);
        else if (s.Mode == QuizModes.Rush && score >= 12) Progression.GiveChest(p, Chests.Common);
        return Result(s, success, 0, gold, null, record);
    }

    private static QuizResultDto Result(QuizSession s, bool won, int bonus, int gold, string? loot, bool record) =>
        new(won, s.Answered, s.CorrectCount, s.XpTotal + bonus, bonus, gold, loot, s.BestCombo,
            s.Mistakes.Select(m => new MistakeDto(m.Prompt, m.Given, m.Expected)).ToList(), [], record);

    /// <summary>Retient les coffres gagnés pendant cette action, quelle qu'en soit la raison, et les montre à la fin.</summary>
    private static QuizResultDto? WithChests(Player p, QuizSession s, Dictionary<string, int> before, QuizResultDto? result)
    {
        foreach (var (chest, count) in p.Chests)
            s.Chests.AddRange(Enumerable.Repeat(chest, Math.Max(0, count - before.GetValueOrDefault(chest))));
        return result is null ? null : result with { Chests = s.Chests };
    }

    private bool TimeIsUp(QuizSession s, AnswerRequest request) => s.EndsAt is { } end &&
        progression.Now >= end.AddSeconds(request.TimedOut ? -RushTolerance : RushTolerance);

    /// <summary>Fin du chrono de la course : la question affichée ne compte pas.</summary>
    private AnswerResultDto RanOut(Player p, QuizSession s, Question q, List<GameEventDto> events, Dictionary<string, int> chests)
    {
        var result = Finish(p, s, false, events);
        sessions.Remove(s.Id);
        progression.CheckAchievements(p, events);
        return new AnswerResultDto(false, T("Temps écoulé", "Time's up"), [], q.Verb.Base, string.Join(", ", q.Verb.Meanings), q.Verb.Example, null, null,
            0, 0, false, 0, s.Hp, 0, 0, events, null, WithChests(p, s, chests, result));
    }

    private Rank RankAt(QuizSession s, Player p) => s.Mode == QuizModes.Tower
        ? data.Ranks[Math.Min(s.CorrectCount / FloorsPerRank, questions.RankIndex(p.Rank))]
        : s.Rank;

    private static VerbMastery Mastery(Player p, Verb verb)
    {
        if (!p.Mastery.TryGetValue(verb.Id, out var mastery)) p.Mastery[verb.Id] = mastery = new VerbMastery();
        return mastery;
    }

    /// <summary>Met à jour la mémoire de chaque verbe de la question : pour les paires, chacun selon sa propre réponse.</summary>
    private void MarkVerbs(Player p, Question q, bool correct, AnswerRequest request, List<GameEventDto> events)
    {
        var results = q.Group.Count == 0 ? [(q.Verb, correct)]
            : q.Group.Select((v, i) => (Verb: v, Right: !request.TimedOut && i < request.Answers.Count && q.Accepted[i].Contains(request.Answers[i]))).ToList();
        foreach (var (verb, right) in results)
        {
            var mastery = Mastery(p, verb);
            if (!right)
            {
                mastery.Wrong++;
                mastery.Forget(progression.Today);
                continue;
            }
            mastery.Correct++;
            mastery.Remember(progression.Today);
            if (mastery.Score < Recall.Max || mastery.ExtractedOn is not null) continue;
            mastery.ExtractedOn = progression.Today;
            events.Add(new GameEventDto("shadow", verb.Base, data.Ranks.First(r => r.Id == verb.Rank).Soldier, verb.Rank, p.Shadows));
        }
    }

    /// <summary>Fait avancer la jauge du temps, avec un coffre à chaque quart et un coffre épique à la fin.</summary>
    private void MarkDrill(Player p, Question q, bool correct, List<GameEventDto> events)
    {
        if (q.Case is null || !TenseDrill.Mark(p, q.Tense!, q.Case, correct)) return;
        var (done, total, _, _) = TenseDrill.Progress(p, q.Tense!, data.Verbs);
        if (done == total)
        {
            Progression.GiveChest(p, Chests.Epic);
            events.Add(new GameEventDto("drill", q.Tense!.Name, T($"{total} phrases écrites sans faute, +1 {data.Chests.First(c => c.Id == Chests.Epic).Name}", $"{total} sentences written without a mistake, +1 {data.Chests.First(c => c.Id == Chests.Epic).Name}")));
        }
        else if (done * 4 / total > (done - 1) * 4 / total) Progression.GiveChest(p, Chests.Common);
    }

    private DrillDto? DrillOf(Player p, QuizSession s) =>
        s.IsDrill ? TenseDrill.Progress(p, questions.FindTense(s.TenseId), data.Verbs) : null;

    /// <summary>Objectif de la quête du jour que chaque exercice fait avancer.</summary>
    private static string Goal(string type) => type switch
    {
        QuizModes.Listen or QuizModes.Truth or QuizModes.Pairs => QuizModes.EnFr,
        QuizModes.Letters or QuizModes.Mime => QuizModes.FrEn,
        QuizModes.Irregular or QuizModes.Tense or QuizModes.Proof or QuizModes.Order => QuizModes.Conjugation,
        _ => type
    };

    private void DefeatBoss(Player p, Rank rank, List<GameEventDto> events)
    {
        p.DefeatedBosses.Add(rank.Id);
        var next = questions.RankIndex(rank.Id) + 1;
        if (rank.Id != p.Rank || next >= data.Ranks.Count) return;
        p.Rank = data.Ranks[next].Id;
        events.Add(new GameEventDto("rank-up", T($"Rang {p.Rank}", $"Rank {p.Rank}"), T($"Le portail « {data.Ranks[next].GateName} » est ouvert", $"The “{data.Ranks[next].GateName}” gate is open"), p.Rank));
    }

    private CheckResult Check(Question q, List<string> answers)
    {
        if (answers.Count != q.Accepted.Count) return new CheckResult(false);
        if (q.Input == InputKinds.Choice) return new CheckResult(q.Choices.Contains(answers[0]) && q.Accepted[0].Contains(answers[0]));
        return q.Type switch
        {
            QuizModes.Pairs => new CheckResult(q.Accepted.Zip(answers).All(pair => pair.First.Contains(pair.Second))),
            QuizModes.Order => new CheckResult(AnswerChecker.Clean(answers[0]) == AnswerChecker.Clean(q.Accepted[0][0])),
            QuizModes.Mime => CheckMime(q, answers[0]),
            QuizModes.EnFr => AnswerChecker.CheckMeaning(answers[0], q.Accepted[0], data.Verbs.SelectMany(v => v.Meanings)),
            QuizModes.FrEn or QuizModes.Letters => CheckWord(q, answers[0]),
            QuizModes.Conjugation => AnswerChecker.CheckConjugation(answers[0], q.Accepted[0], q.Subject!, q.Form!),
            _ => CheckForms(q, answers)
        };
    }

    private CheckResult CheckWord(Question q, string answer) =>
        AnswerChecker.CheckWord(answer, q.Accepted[0], data.Verbs.Select(v => v.Base).Except(q.Accepted[0]));

    private static CheckResult CheckForms(Question q, List<string> answers)
    {
        var results = q.Accepted.Zip(answers).Select(pair => AnswerChecker.CheckForm(pair.Second, pair.First)).ToList();
        return results.All(r => r.Correct) ? new CheckResult(true, results.Find(r => r.Note is not null)?.Note) : new CheckResult(false);
    }

    private CheckResult CheckMime(Question q, string answer)
    {
        var check = CheckWord(q, answer);
        if (!check.Correct || AnswerChecker.CheckWord(answer, [q.Verb.Base], q.Accepted[0].Skip(1)) is { Correct: true }) return check;
        var given = answer.Trim();
        return new CheckResult(true, T($"« {given} » convient aussi. Le verbe à retenir ici : {q.Verb.Base}.", $"“{given}” works too. The verb to remember here: {q.Verb.Base}."));
    }

    private static int AnswerXp(Player p, QuizSession s, Question q)
    {
        var difficulty = q.Type switch
        {
            QuizModes.Truth => 0.5,
            QuizModes.Pairs => 1.8,
            QuizModes.Conjugation or QuizModes.Irregular or QuizModes.Dictation => 1.6,
            QuizModes.Proof => 1.3,
            _ => q.Input == InputKinds.Choice ? 1 : 1.3
        };
        var combo = 1 + Math.Min(s.Combo - 1, 10) * 0.05;
        return (int)Math.Round(s.Rank.Xp * difficulty * combo * Progression.XpFactor(p) * (s.DoubleXp ? 2 : 1) * (q.Golden ? GoldenFactor : 1));
    }

    private QuizStateDto State(QuizSession s, Player p) => new(s.Id, s.Mode, s.Rank.Id, s.IsDrill ? questions.FindTense(s.TenseId).Name : s.Rank.GateName, s.Hp, s.MaxHp, s.Total,
        s.BossHp, s.IsBoss ? s.Rank.BossHp : 0, s.IsBoss ? s.Rank.BossName : null, TotalHints(s, p), Owned(p, "potion"), s.DoubleXp,
        s.TenseId, s.Answered, s.Combo, s.Current.ToDto(p),
        s.IsEndless, s.EndsAt is { } end ? Math.Max(1, (int)Math.Ceiling((end - progression.Now).TotalSeconds)) : 0,
        s.IsEndless ? p.Count(s.Mode + "Best") : 0, s.CorrectCount, DrillOf(p, s));

    private QuizSession Find(Guid id) => sessions.Find(id) ?? throw new NotFoundException(T("Ce combat est terminé ou a expiré.", "This fight is over or has expired."));
    private static int Owned(Player p, string item) => p.Inventory.GetValueOrDefault(item);
    private static int TotalHints(QuizSession s, Player p) => s.Hints + Owned(p, "scroll");

    private static string PromptText(Question q) => q.Type == QuizModes.Mime ? $"Mime : {q.Verb.Meanings[0]}" : q.Type == QuizModes.Proof ? $"{q.Verb.Base} · {q.Tense!.Name}" : q.Type != QuizModes.Conjugation ? q.Prompt : $"{q.Prompt} · {q.Tense!.Name} · {q.Subject}";
    private static string ExpectedText(Question q) => string.Join(" / ", q.Accepted.Select((_, i) => ExpectedField(q, i)));

    private static string GivenText(Question q, List<string> answers) => q.Type == QuizModes.Pairs
        ? string.Join(" / ", q.Group.Zip(answers).Select(x => $"{x.First.Base} = {x.Second}")) : string.Join(" / ", answers);

    private static string ExpectedField(Question q, int field) => q.Type switch
    {
        QuizModes.Pairs => $"{q.Group[field].Base} = {q.Accepted[field][0]}",
        QuizModes.Conjugation => Conjugator.Display(q.Accepted[field][0], q.Form!),
        QuizModes.EnFr => string.Join(", ", q.Accepted[field].Take(3)),
        _ => string.Join(" / ", q.Accepted[field])
    };

    /// <summary>« has gone » devient « h·· g··· ».</summary>
    private static string Mask(string text) => HiddenLetters().Replace(text, "·");

    [GeneratedRegex(@"(?<=\p{L})\p{L}")] private static partial Regex HiddenLetters();
}
