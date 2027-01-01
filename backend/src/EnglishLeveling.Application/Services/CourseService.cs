using EnglishLeveling.Application.Dtos.Courses;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

/// <summary>Parcours TOEIC ou TCF : leçons, entraînements au format de l'examen, tests blancs et révision des erreurs.</summary>
public sealed class CourseService(
    IPlayerRepository players, ITrainingSessionRepository sessions, IGameDataRepository data, Progression progression, Random random) : ICourseService
{
    // Entraînements sans unité de cours.
    public const string Review = "review";
    public const string Words = "words";
    public const string Placement = "placement";
    public const string Simulation = "simulation";
    public const int PassPercent = 70;
    private const int WordsPerSession = 10;
    private const int ReviewLength = 12;
    private const int WordsPerDay = 12;
    private const int SimulationsKept = 30;
    /// <summary>Test de niveau : bonnes réponses, sur quatre, pour passer au rang suivant.</summary>
    private const int PlacementPass = 3;
    // Rythme de l'examen. TOEIC : 75 minutes pour 100 questions de lecture ; à l'écoute, le temps de l'enregistrement et de la réponse.
    // TCF : 60 minutes pour 47 questions de structures et de lecture, 25 minutes pour 29 questions d'écoute.
    private static int ReadingSeconds => IsFrench ? 75 : 45;
    private static int ListeningSeconds => IsFrench ? 50 : 35;

    public Task<CoursesDto> GetCoursesAsync(CancellationToken ct) => players.UpdateAsync(p => new CoursesDto(
        data.Courses.Select(c => new CourseDto(c.Rank, c.Title, c.Cefr, c.Target, c.Intro, c.Units.Count(u => IsDone(p, u.Id)),
            c.Units.Select(u => new UnitSummaryDto(u.Id, u.Kind, u.Title, u.Intro, QuestionCount(u), Best(p, u.Id), IsDone(p, u.Id))).ToList())).ToList(),
        p.TrainingMistakes.Count(k => FindUnit(UnitOf(k)) is not null), Suggested(p), p.Placement is not null, DueWords(p).Count, p.Words.Count,
        data.Courses.Sum(c => c.Units.Sum(u => u.Words.Count)), p.Simulations), ct);

    public Task<LessonDto> GetLessonAsync(string unitId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var (course, unit) = Require(unitId);
        var next = course.Units.ElementAtOrDefault(course.Units.IndexOf(unit) + 1);
        return new LessonDto(unit.Id, course.Rank, unit.Kind, unit.Title, unit.Intro, unit.Points, unit.Trap, unit.Words,
            QuestionCount(unit), Best(p, unit.Id), IsDone(p, unit.Id), next?.Id);
    }, ct);

    public Task<TrainingDto> StartAsync(string unitId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var session = unitId switch
        {
            Review => CreateReview(p),
            Words => CreateWords(p),
            Placement => CreatePlacement(),
            Simulation => CreateSimulation(p),
            _ => CreateSession(unitId)
        };
        if (session.IsExam)
            session.EndsAt = progression.Now.AddSeconds(session.Questions.Sum(q => IsListening(q.Part) ? ListeningSeconds : ReadingSeconds));
        sessions.Add(session);
        return ToDto(session);
    }, ct);

    public TrainingDto Resume(Guid sessionId) => ToDto(Find(sessionId));

    private TrainingDto ToDto(TrainingSession s)
    {
        lock (s)
        {
            var seconds = s.EndsAt is { } end ? Math.Max(1, (int)Math.Ceiling((end - progression.Now).TotalSeconds)) : 0;
            return new TrainingDto(s.Id, s.UnitId, s.Kind, s.Rank.Id, s.Title, seconds, s.Questions.Count(),
                s.Groups.Select(g => new TrainingGroupDto(g.Part, g.Audio, g.Passage,
                    g.Questions.Select(q => new TrainingQuestionDto(q.Index, q.Prompt, q.Choices)).ToList())).ToList(),
                s.Questions.Where(q => s.Answers.ContainsKey(q.Index)).Select(q => new SavedAnswerDto(q.Index, s.Answers[q.Index], Correct(s, q))).ToList());
        }
    }

    /// <summary>Correction d'une question, vide pendant un test : rien n'est révélé avant la fin.</summary>
    private static TrainingFeedbackDto Correct(TrainingSession s, TrainingQuestion q) =>
        s.IsExam ? new TrainingFeedbackDto(null, null, null) : new TrainingFeedbackDto(IsRight(s, q), q.Right, q.Why);

    public TrainingFeedbackDto Answer(Guid sessionId, TrainingAnswerRequest request)
    {
        var session = Find(sessionId);
        var question = session.Questions.FirstOrDefault(q => q.Index == request.Index) ?? throw new NotFoundException(T("Question inconnue.", "Unknown question."));
        if (request.Choice >= question.Choices.Count) throw new NotFoundException(T("Choix inconnu.", "Unknown choice."));
        lock (session)
        {
            // Au test blanc, comme sur la vraie feuille de réponses, on peut changer d'avis.
            if (session.IsExam)
            {
                session.Answers[request.Index] = request.Choice;
            }
            else if (!session.Answers.TryAdd(request.Index, request.Choice)) throw new ConflictException(T("Cette question a déjà reçu une réponse.", "This question has already been answered."));
            return Correct(session, question);
        }
    }

    public Task<TrainingResultDto> FinishAsync(Guid sessionId, CancellationToken ct) => players.UpdateAsync(p =>
    {
        var session = Find(sessionId);
        sessions.Remove(sessionId);
        progression.RollDay(p);

        var questions = session.Questions.ToList();
        var correct = 0;
        foreach (var q in questions)
        {
            var right = IsRight(session, q);
            if (q.IsWord) Memorize(p, q.Key, right);
            if (right)
            {
                correct++;
                p.TrainingMistakes.Remove(q.Key);
            }
            // Le test de niveau dépasse exprès ce que tu sais, et les mots du jour ont déjà leur propre calendrier.
            else if (session.UnitId is not (Placement or Words) && !p.TrainingMistakes.Contains(q.Key)) p.TrainingMistakes.Add(q.Key);
        }

        var percent = (int)Math.Round(100.0 * correct / questions.Count);
        var passed = percent >= PassPercent;
        var isUnit = FindUnit(session.UnitId) is not null;
        var alreadyDone = isUnit && IsDone(p, session.UnitId);
        var firstPass = passed && !alreadyDone && isUnit;
        if (isUnit) Record(p, session.UnitId, percent);
        if (session.UnitId == Placement) p.Placement = Level(session);
        if (session.UnitId == Simulation)
        {
            p.Simulations.Add(new SimulationScore(progression.Today, Percent(session, listening: true), Percent(session, listening: false)));
            if (p.Simulations.Count > SimulationsKept) p.Simulations.RemoveAt(0);
        }

        // Refaire une unité déjà réussie reste utile, mais rapporte moitié moins.
        var xp = (int)Math.Round(correct * session.Rank.Xp * (session.IsExam && isUnit ? 1.5 : 1) * (alreadyDone ? 0.5 : 1) * Progression.XpFactor(p));
        var gold = firstPass ? (int)Math.Round(session.Rank.Gold * (session.IsExam ? 3 : 1) * Progression.GoldFactor(p)) : 0;
        p.Gold += gold;

        var events = new List<GameEventDto>();
        progression.AddXp(p, xp, events);
        if (firstPass) p.Increment(session.IsExam ? "exams" : "lessons");
        if (correct > 0) progression.AdvanceQuest(p, "training", events);
        progression.CheckAchievements(p, events);

        return new TrainingResultDto(session.UnitId, session.Kind, correct, questions.Count, percent, passed, firstPass, xp, gold,
            questions.GroupBy(q => q.Part).OrderBy(g => g.Key).Select(g => new PartScoreDto(g.Key, g.Count(q => IsRight(session, q)), g.Count())).ToList(),
            questions.Where(q => !IsRight(session, q)).Select(q => new CorrectionDto(q.Part, q.Prompt,
                session.Answers.TryGetValue(q.Index, out var given) ? q.Choices[given] : null, q.Choices[q.Right], q.Why)).ToList(),
            events, session.UnitId == Placement ? p.Placement : null);
    }, ct);

    private void Memorize(Player p, string key, bool right)
    {
        if (!p.Words.TryGetValue(key, out var memory)) p.Words[key] = memory = new Recall();
        if (right) memory.Remember(progression.Today);
        else memory.Forget(progression.Today);
    }

    /// <summary>Premier rang où il manque trop de réponses : c'est là qu'il y a le plus à apprendre.</summary>
    private string Level(TrainingSession session) => data.Courses.FirstOrDefault(c =>
        session.Questions.Count(q => IsRight(session, q) && FindUnit(UnitOf(q.Key))!.Value.Course == c) < PlacementPass)?.Rank ?? data.Courses[^1].Rank;

    /// <summary>Rang du premier cours inachevé, à partir du niveau trouvé par le test.</summary>
    private string Suggested(Player p)
    {
        var start = Math.Max(0, data.Courses.ToList().FindIndex(c => c.Rank == p.Placement));
        return (data.Courses.Skip(start).FirstOrDefault(c => c.Units.Any(u => !IsDone(p, u.Id))) ?? data.Courses[^1]).Rank;
    }

    private static int Percent(TrainingSession s, bool listening)
    {
        var questions = s.Questions.Where(q => IsListening(q.Part) == listening).ToList();
        return questions.Count == 0 ? 0 : (int)Math.Round(100.0 * questions.Count(q => IsRight(s, q)) / questions.Count);
    }

    private List<string> DueWords(Player p) => p.Words.Where(w => w.Value.IsDue(progression.Today) && FindWord(w.Key) is not null)
        .OrderBy(w => w.Value.DueOn).Select(w => w.Key).ToList();

    private (CourseUnit Unit, int Index)? FindWord(string key) =>
        FindUnit(UnitOf(key)) is { } found && int.Parse(key.Split(':')[2]) is var i && i < found.Unit.Words.Count ? (found.Unit, i) : null;

    /// <summary>Les mots à revoir aujourd'hui, complétés par des mots nouveaux du cours conseillé.</summary>
    private TrainingSession CreateWords(Player p)
    {
        var suggested = Suggested(p);
        var fresh = data.Courses.SkipWhile(c => c.Rank != suggested).Concat(data.Courses.TakeWhile(c => c.Rank != suggested))
            .SelectMany(c => c.Units).SelectMany(u => u.Words.Select((_, i) => $"{u.Id}:w:{i}")).Where(k => !p.Words.ContainsKey(k));
        var keys = DueWords(p).Concat(fresh).Take(WordsPerDay).ToArray();
        if (keys.Length == 0) throw new ConflictException(T("Tous les mots sont à jour : reviens demain.", "All your words are up to date: come back tomorrow."));
        random.Shuffle(keys);
        var questions = keys.Select((k, index) => FindWord(k) is { } w ? WordQuestion(w.Unit, w.Index, index) : throw new NotFoundException(T("Mot inconnu.", "Unknown word."))).ToList();
        return new TrainingSession
        {
            UnitId = Words, Kind = UnitKinds.Vocabulary, Title = T("Mots du jour", "Today's words"), Rank = data.Ranks.First(r => r.Id == suggested),
            Groups = [new TrainingGroup(0, [], null, questions)]
        };
    }

    /// <summary>Quatre questions par rang : une question-réponse à l'écoute, deux phrases et un mot.</summary>
    private TrainingSession CreatePlacement()
    {
        var index = 0;
        var groups = data.Courses.Select(c => PickQuestions(c.Units, 2, 1, ref index))
            .Concat(data.Courses.SelectMany(c =>
            {
                var unit = Pick(c.Units.Where(u => u.Words.Count > 0));
                return new[]
                {
                    PickQuestions(c.Units, 5, 2, ref index),
                    new TrainingGroup(0, [], null, [WordQuestion(unit, random.Next(unit.Words.Count), index++)])
                };
            })).ToList();
        return new TrainingSession { UnitId = Placement, Kind = UnitKinds.Exam, Title = T("Test de niveau", "Placement test"), Rank = data.Ranks[0], Groups = groups };
    }

    /// <summary>Un quart d'examen, avec les mêmes épreuves que le TOEIC ou le TCF, tiré au hasard dans tous les rangs.</summary>
    private TrainingSession CreateSimulation(Player p)
    {
        var index = 0;
        var units = data.Courses.SelectMany(c => c.Units).ToList();
        List<TrainingGroup> groups =
        [
            PickQuestions(units, 2, 6, ref index), .. PickGroups(units, 3, 3, ref index), .. PickGroups(units, 4, 3, ref index),
            PickQuestions(units, 5, 8, ref index), .. PickGroups(units, 6, 1, ref index), .. PickGroups(units, 7, 4, ref index)
        ];
        return new TrainingSession
        {
            UnitId = Simulation, Kind = UnitKinds.Exam, Title = T("Simulation TOEIC", "TCF simulation"), Rank = data.Ranks.First(r => r.Id == p.Rank), Groups = groups
        };
    }

    /// <summary>Des questions indépendantes (parties 2 et 5), mélangées entre plusieurs unités.</summary>
    private TrainingGroup PickQuestions(IReadOnlyList<CourseUnit> units, int part, int count, ref int index)
    {
        var all = Exercises(units, part).SelectMany(x => x.Group.Questions.Select((q, i) => (Key: $"{x.Key}:{i}", Question: q))).ToArray();
        random.Shuffle(all);
        var picked = all.Take(count).ToList();
        return Build(new ExerciseGroup(part, []), picked.Select(x => x.Key), picked.Select(x => x.Question), ref index);
    }

    /// <summary>Des documents entiers (parties 3, 4, 6 et 7), avec toutes leurs questions.</summary>
    private List<TrainingGroup> PickGroups(IReadOnlyList<CourseUnit> units, int part, int count, ref int index)
    {
        var all = Exercises(units, part).ToArray();
        random.Shuffle(all);
        var picked = new List<TrainingGroup>();
        foreach (var (key, group) in all.Take(count)) picked.Add(Build(group, group.Questions.Select((_, i) => $"{key}:{i}"), group.Questions, ref index));
        return picked;
    }

    private static IEnumerable<(string Key, ExerciseGroup Group)> Exercises(IEnumerable<CourseUnit> units, int part) =>
        units.SelectMany(u => u.Groups.Select((g, i) => (Key: $"{u.Id}:{i}", Group: g))).Where(x => x.Group.Part == part);

    private T Pick<T>(IEnumerable<T> items)
    {
        var all = items.ToList();
        return all[random.Next(all.Count)];
    }

    private TrainingSession CreateSession(string unitId)
    {
        var (course, unit) = Require(unitId);
        var index = 0;
        var groups = unit.Words.Count > 0
            ? [new TrainingGroup(0, [], null, Sample(Enumerable.Range(0, unit.Words.Count), WordsPerSession).Select(i => WordQuestion(unit, i, index++)).ToList())]
            : unit.Groups.Select((g, gi) => Build(g, g.Questions.Select((_, qi) => $"{unit.Id}:{gi}:{qi}"), g.Questions, ref index)).ToList();
        return new TrainingSession { UnitId = unit.Id, Kind = unit.Kind, Title = unit.Title, Rank = RankOf(course), Groups = groups };
    }

    /// <summary>Reprend les erreurs les plus anciennes, avec leur document ou leur enregistrement.</summary>
    private TrainingSession CreateReview(Player p)
    {
        var groups = new List<TrainingGroup>();
        var index = 0;
        Course? last = null;
        foreach (var unitKeys in p.TrainingMistakes.Take(ReviewLength).GroupBy(UnitOf))
        {
            if (FindUnit(unitKeys.Key) is not { } found) continue;
            var (course, unit) = found;
            last = course;
            foreach (var part in unitKeys.GroupBy(k => k.Split(':')[1]))
            {
                if (part.Key == "w")
                {
                    var words = part.Select(k => int.Parse(k.Split(':')[2])).Where(i => i < unit.Words.Count).ToList();
                    if (words.Count > 0) groups.Add(new TrainingGroup(0, [], null, words.Select(i => WordQuestion(unit, i, index++)).ToList()));
                    continue;
                }
                var group = unit.Groups.ElementAtOrDefault(int.Parse(part.Key));
                var keys = part.Where(k => int.Parse(k.Split(':')[2]) < group?.Questions.Count).ToList();
                if (group is not null && keys.Count > 0)
                    groups.Add(Build(group, keys, keys.Select(k => group.Questions[int.Parse(k.Split(':')[2])]), ref index));
            }
        }
        if (last is null) throw new ConflictException(T("Aucune erreur à réviser pour l'instant.", "No mistakes to review for now."));
        return new TrainingSession { UnitId = Review, Kind = Review, Title = T("Révision de tes erreurs", "Review of your mistakes"), Rank = RankOf(last), Groups = groups };
    }

    private TrainingGroup Build(ExerciseGroup group, IEnumerable<string> keys, IEnumerable<Exercise> exercises, ref int index)
    {
        var questions = new List<TrainingQuestion>();
        foreach (var (key, e) in keys.Zip(exercises))
        {
            var (choices, right) = Shuffle(e.Choices);
            questions.Add(new TrainingQuestion(index++, key, group.Part, e.Prompt, choices, right, e.Why));
        }
        return new TrainingGroup(group.Part, group.Audio, group.Passage, questions);
    }

    private TrainingQuestion WordQuestion(CourseUnit unit, int i, int index)
    {
        var word = unit.Words[i];
        var toMeaning = random.Next(2) == 0;
        var others = Sample(Enumerable.Range(0, unit.Words.Count).Where(x => x != i), 3).Select(x => unit.Words[x]);
        var (choices, right) = Shuffle(others.Prepend(word).Select(w => toMeaning ? w.Meaning : w.Text).ToList());
        return new TrainingQuestion(index, $"{unit.Id}:w:{i}", 0, toMeaning ? word.Text : word.Meaning, choices, right,
            T($"{word.Text} = {word.Meaning}. Exemple : {word.Example}", $"{word.Text} = {word.Meaning}. Example: {word.Example}"));
    }

    private (List<string> Choices, int Right) Shuffle(List<string> choices)
    {
        var shuffled = choices.ToArray();
        random.Shuffle(shuffled);
        return ([.. shuffled], Array.IndexOf(shuffled, choices[0]));
    }

    private int[] Sample(IEnumerable<int> source, int count)
    {
        var items = source.ToArray();
        random.Shuffle(items);
        return items[..Math.Min(count, items.Length)];
    }

    private void Record(Player p, string unitId, int percent)
    {
        if (!p.Training.TryGetValue(unitId, out var record)) p.Training[unitId] = record = new TrainingRecord();
        record.Attempts++;
        record.Best = Math.Max(record.Best, percent);
        record.LastOn = progression.Today;
    }

    private static bool IsRight(TrainingSession s, TrainingQuestion q) => s.Answers.TryGetValue(q.Index, out var given) && given == q.Right;
    private static bool IsListening(int part) => part is >= 1 and <= 4;
    private static string UnitOf(string key) => key.Split(':')[0];
    private static int? Best(Player p, string unitId) => p.Training.GetValueOrDefault(unitId)?.Best;
    private static bool IsDone(Player p, string unitId) => Best(p, unitId) >= PassPercent;
    private static int QuestionCount(CourseUnit u) => u.Words.Count > 0 ? Math.Min(WordsPerSession, u.Words.Count) : u.Groups.Sum(g => g.Questions.Count);
    private Rank RankOf(Course course) => data.Ranks.First(r => r.Id == course.Rank);
    private TrainingSession Find(Guid id) => sessions.Find(id) ?? throw new NotFoundException(T("Cet entraînement est terminé ou a expiré.", "This training is over or has expired."));
    private (Course Course, CourseUnit Unit) Require(string id) => FindUnit(id) ?? throw new NotFoundException(T("Cours inconnu.", "Unknown course."));

    private (Course Course, CourseUnit Unit)? FindUnit(string id)
    {
        foreach (var course in data.Courses)
            if (course.Units.Find(u => u.Id == id) is { } unit) return (course, unit);
        return null;
    }
}
