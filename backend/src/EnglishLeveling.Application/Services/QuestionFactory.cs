using System.Text.RegularExpressions;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

/// <summary>Choisit les verbes (en priorité ceux à revoir) et fabrique les questions.</summary>
public sealed partial class QuestionFactory(IGameDataRepository data, Progression progression, Random random)
{
    /// <summary>Au-delà, on consolide les verbes en cours avant d'en montrer de nouveaux.</summary>
    private const int LearningAtOnce = 20;
    private const int PairCount = 4;
    /// <summary>Entraînement d'un temps : questions à attendre avant de revoir le même verbe.</summary>
    private const int DrillGap = 3;
    private const double RetryChance = 0.6;

    public int RankIndex(string rankId) => data.Ranks.ToList().FindIndex(r => r.Id == rankId);

    public IReadOnlyList<Tense> TensesUpTo(string rankId) =>
        data.Tenses.Where(t => RankIndex(t.Rank) <= RankIndex(rankId)).ToList();

    /// <summary>Verbes déjà vus dont la révision tombe aujourd'hui, les moins sûrs d'abord.</summary>
    public List<Verb> DueVerbs(Player player) => data.Verbs
        .Where(v => player.Mastery.TryGetValue(v.Id, out var m) && m.IsDue(progression.Today))
        .OrderBy(v => player.Mastery[v.Id].Score).ToList();

    public Question Create(Player player, string mode, Rank rank, string? tenseId, IReadOnlyList<Verb> used, int index,
        string? last = null, bool audio = false)
    {
        var question = mode == QuizModes.Drill
            ? Drill(player, FindTense(tenseId), used, index)
            : Build(player, mode, rank, tenseId, used, index, last, audio);
        // Un verbe à revoir déjà raté a trois fois plus de chances d'être doré : la chance tombe là où elle sert.
        var weak = player.Mastery.TryGetValue(question.Verb.Id, out var m) && m.Wrong > 0 && m.IsDue(progression.Today);
        return question with { Golden = random.NextDouble() < (weak ? 0.15 : 0.05) };
    }

    private Question Build(Player player, string mode, Rank rank, string? tenseId, IReadOnlyList<Verb> used, int index, string? last, bool audio)
    {
        var type = mode switch
        {
            QuizModes.Mixed or QuizModes.Review => Pick(QuizModes.EnFr, QuizModes.FrEn),
            QuizModes.Boss => Pick(QuizModes.EnFr, QuizModes.FrEn, QuizModes.Conjugation, QuizModes.Conjugation, QuizModes.Irregular),
            QuizModes.Rush => Pick(QuizModes.Truth, QuizModes.Truth, QuizModes.EnFr, QuizModes.FrEn),
            // Jamais deux fois de suite le même exercice : la surprise garde l'attention.
            QuizModes.Arcade or QuizModes.Tower => Pick(QuizModes.Exercises
                .Where(t => t != last && (audio || t is not (QuizModes.Listen or QuizModes.Dictation))).ToArray()),
            _ => mode
        };

        Tense? tense = null;
        if (type is QuizModes.Conjugation or QuizModes.Tense or QuizModes.Proof)
        {
            tense = tenseId is null
                ? PickWeighted(TensesUpTo(rank.Id), t => TenseWeight(player, t))
                : FindTense(tenseId);
        }

        IEnumerable<Verb> pool = mode == QuizModes.Review
            ? DueVerbs(player)
            : data.Verbs.Where(v => RankIndex(v.Rank) <= RankIndex(rank.Id));
        if (type == QuizModes.Irregular) pool = pool.Where(v => v.Irregular);
        if (tense is { Continuous: true }) pool = pool.Where(v => !v.Stative && (type == QuizModes.Conjugation || !v.Punctual));
        if (type == QuizModes.Mime) pool = pool.Where(v => v.Mime is not null);
        if (type == QuizModes.Order) pool = pool.Where(v => v.Example.Split(' ').Length >= 4);
        if (type == QuizModes.Letters) pool = pool.Where(v => v.Base.Distinct().Count() >= 3 && !v.Pronominal);
        // « be » a ses propres accords ; « read » a trois formes identiques et ne laisse pas assez de fautes à proposer.
        if (type == QuizModes.Proof) pool = pool.Where(v => v.Base != "be" && v.Participle[0] != v.Base);

        var candidates = pool.ToList();
        // Pas de répétition tant qu'il reste des verbes ; ensuite on évite seulement de reposer le même deux fois de suite.
        var fresh = candidates.Except(used).ToList();
        if (fresh.Count == 0) fresh = candidates.Where(v => v != used.LastOrDefault()).ToList();
        var learning = player.Mastery.Values.Count(m => m.Score < Recall.Max);
        var verb = PickWeighted(fresh.Count > 0 ? fresh : candidates, v => VerbWeight(player, v, rank, learning));

        var seconds = rank.Seconds == 0 || mode == QuizModes.Rush ? 0 : rank.Seconds + player.Stat(StatNames.Agility) * 0.5;
        return type switch
        {
            QuizModes.EnFr => EnglishToFrench(verb, rank, index, seconds, mode == QuizModes.Rush),
            QuizModes.FrEn => FrenchToEnglish(verb, rank, index, seconds, mode == QuizModes.Rush),
            QuizModes.Mime => Mime(verb, rank, index, seconds),
            QuizModes.Truth => TrueOrFalse(verb, index, seconds),
            QuizModes.Listen => Listen(verb, index, seconds),
            QuizModes.Pairs => Pairs(player, verb, candidates, rank, learning, index, seconds),
            QuizModes.Letters => Letters(verb, index, seconds),
            QuizModes.Order => WordOrder(verb, index, seconds),
            QuizModes.Tense => SpotTense(verb, tense!, rank, index, seconds),
            QuizModes.Proof => Proofread(verb, tense!, index, seconds),
            QuizModes.Irregular => ThreeForms(verb, index, seconds),
            QuizModes.Dictation => Dictation(verb, index, seconds),
            _ => Conjugation(verb, tense!, rank, index, seconds)
        };
    }

    private Question EnglishToFrench(Verb verb, Rank rank, int index, double seconds, bool quick)
    {
        var choice = quick || random.NextDouble() < rank.ChoiceRatio;
        return new Question(index, QuizModes.EnFr, choice ? InputKinds.Choice : InputKinds.Text, verb, Conjugator.Citation(verb),
            T("Traduis en français", "Translate into English"), [verb.Meanings], choice ? Choices(verb, v => v.Meanings[0]) : [], Scale(seconds, choice ? 1 : 1.3));
    }

    private Question FrenchToEnglish(Verb verb, Rank rank, int index, double seconds, bool quick)
    {
        var choice = quick || random.NextDouble() < rank.ChoiceRatio;
        var prompt = verb.Meanings[0];
        // « parler » peut se dire speak ou talk : tous les verbes qui portent cette traduction sont acceptés.
        var accepted = data.Verbs.Where(v => v != verb && v.Meanings.Contains(prompt)).Select(v => v.Base).Prepend(verb.Base).ToList();
        return new Question(index, QuizModes.FrEn, choice ? InputKinds.Choice : InputKinds.Text, verb, prompt,
            T("Traduis en anglais", "Translate into French"), [accepted], choice ? Choices(verb, v => v.Base) : [], Scale(seconds, choice ? 1 : 1.3));
    }

    /// <summary>Une image a souvent plusieurs bonnes réponses : les verbes proches sont acceptés, et jamais proposés comme pièges.</summary>
    private Question Mime(Verb verb, Rank rank, int index, double seconds)
    {
        var choice = random.NextDouble() < rank.ChoiceRatio;
        List<string> accepted = [verb.Base, .. verb.Mime!];
        return new Question(index, QuizModes.Mime, choice ? InputKinds.Choice : InputKinds.Text, verb, T("Que se passe-t-il ?", "What is happening?"),
            choice ? T("Regarde l'action et choisis le verbe", "Watch the action and choose the verb")
                : T("Regarde l'action et écris le verbe en anglais", "Watch the action and write the verb in French"), [accepted],
            choice ? Choices(verb, v => v.Base, accepted) : [], Scale(seconds, choice ? 1.3 : 1.8));
    }

    private static Question ThreeForms(Verb verb, int index, double seconds) =>
        new(index, QuizModes.Irregular, InputKinds.Forms, verb, Conjugator.Citation(verb),
            T("Donne le prétérit et le participe passé", "Give the present with “je” and the past participle"),
            [verb.Past, verb.Participle], [], Scale(seconds, 2));

    /// <summary>La phrase d'exemple est lue à voix haute ; il faut écrire la forme du verbe qu'on entend.</summary>
    private static Question Dictation(Verb verb, int index, double seconds)
    {
        var (gap, accepted) = Gap(verb);
        return new Question(index, QuizModes.Dictation, InputKinds.Text, verb, gap, T("Écoute et écris le verbe manquant", "Listen and write the missing verb"),
            [accepted], [], Scale(seconds, 2)) { Speech = verb.Example };
    }

    /// <summary>« He gave me a book. » devient « He ___ me a book. », avec les formes acceptées dans le trou.</summary>
    public static (string Gap, List<string> Accepted) Gap(Verb verb)
    {
        // En français, chaque forme compte seule : « mange » et « manges » se prononcent pareil mais ne se remplacent pas.
        List<List<string>> forms = [[verb.Base], [verb.ThirdPerson], verb.Past, verb.Participle, verb.Gerund, .. verb.Forms?.All().Select(f => new List<string> { f }) ?? []];
        var word = Words().Matches(verb.Example).Select(m => m.Value).First(w => forms.Any(f => f.Contains(w.ToLowerInvariant())));
        var heard = word.ToLowerInvariant();
        // La forme entendue d'abord, puis ses variantes d'orthographe (dreamed / dreamt).
        var accepted = forms.First(f => f.Contains(heard)).Where(f => f != heard).Prepend(heard).ToList();
        var at = verb.Example.IndexOf(word, StringComparison.Ordinal);
        return (verb.Example[..at] + "___" + verb.Example[(at + word.Length)..], accepted);
    }

    private Question Conjugation(Verb verb, Tense tense, Rank rank, int index, double seconds)
    {
        var subject = Pick(Conjugator.Subjects);
        var form = Pick(rank.Forms.Where(f => Conjugator.Supports(tense.Id, f)).ToArray());
        return new Question(index, QuizModes.Conjugation, InputKinds.Text, verb, Conjugator.Citation(verb), T("Conjugue le verbe", "Conjugate the verb"),
            [Conjugator.Conjugate(verb, tense.Id, subject, form)], [], Scale(seconds, 1.8), tense, subject, form,
            rank.ShowFormula ? tense.Formula : null);
    }

    public Tense FindTense(string? id) => data.Tenses.FirstOrDefault(t => t.Id == id) ?? throw new NotFoundException(T("Temps inconnu.", "Unknown tense."));

    /// <summary>
    /// Une phrase pas encore réussie : souvent une de celles ratées, sinon une nouvelle, en commençant par les verbes les plus simples.
    /// Quand tout est réussi, on révise au hasard.
    /// </summary>
    private Question Drill(Player player, Tense tense, IReadOnlyList<Verb> used, int index)
    {
        var all = TenseDrill.Cases(tense, data.Verbs);
        var open = all.Where(c => !TenseDrill.IsDone(player, tense, c)).ToList();
        if (open.Count == 0) open = all;
        var recent = used.TakeLast(DrillGap).ToList();
        var spaced = open.Where(c => !recent.Contains(c.Verb)).ToList();
        if (spaced.Count == 0) spaced = open;

        var missed = spaced.Where(c => TenseDrill.IsMissed(player, tense, c)).ToList();
        var fresh = spaced.Where(c => !TenseDrill.IsMissed(player, tense, c)).ToList();
        var pool = missed.Count > 0 && (fresh.Count == 0 || random.NextDouble() < RetryChance)
            ? missed : fresh.GroupBy(c => c.Verb.Rank).MinBy(g => RankIndex(g.Key))!.ToList();
        var pick = Pick(pool.ToArray());
        var subject = Pick(pick.Subjects);
        return new Question(index, QuizModes.Conjugation, InputKinds.Text, pick.Verb, Conjugator.Citation(pick.Verb), T("Conjugue le verbe", "Conjugate the verb"),
            [Conjugator.Conjugate(pick.Verb, tense.Id, subject, pick.Form)], [], 0, tense, subject, pick.Form, tense.Formula) { Case = pick };
    }

    private Question TrueOrFalse(Verb verb, int index, double seconds)
    {
        var right = random.Next(2) == 0;
        var shown = right ? verb.Meanings[0] : Choices(verb, v => v.Meanings[0]).First(c => c != verb.Meanings[0]);
        return new Question(index, QuizModes.Truth, InputKinds.Choice, verb, $"{verb.Base} = {shown}", T("Vrai ou faux ?", "True or false?"),
            [[right ? T("Vrai", "True") : T("Faux", "False")]], [T("Vrai", "True"), T("Faux", "False")], Scale(seconds, 0.6));
    }

    private Question Listen(Verb verb, int index, double seconds) =>
        new(index, QuizModes.Listen, InputKinds.Choice, verb, T("Quel est ce verbe ?", "What is this verb?"), T("Écoute et choisis le sens", "Listen and choose the meaning"),
            [verb.Meanings], Choices(verb, v => v.Meanings[0]), Scale(seconds, 1)) { Speech = Conjugator.Citation(verb) };

    /// <summary>Quatre verbes à relier à leur sens. Aucun ne partage une traduction avec un autre.</summary>
    private Question Pairs(Player player, Verb verb, List<Verb> pool, Rank rank, int learning, int index, double seconds)
    {
        List<Verb> group = [verb];
        // En révision ou au rang E, il peut manquer de verbes compatibles : on complète avec les autres.
        foreach (var source in new[] { pool, data.Verbs.ToList() })
            while (group.Count < PairCount)
            {
                var left = source.Where(v => group.All(g => g != v && !AnswerChecker.SharesTranslation(g, v))).ToList();
                if (left.Count == 0) break;
                group.Add(PickWeighted(left, v => VerbWeight(player, v, rank, learning)));
            }
        var verbs = group.ToArray();
        random.Shuffle(verbs);
        return new Question(index, QuizModes.Pairs, InputKinds.Pairs, verb, T("Relie les paires", "Match the pairs"), T("Touche un verbe, puis son sens", "Tap a verb, then its meaning"),
            verbs.Select(v => new List<string> { v.Meanings[0] }).ToList(), Shuffled(verbs.Select(v => v.Meanings[0])), Scale(seconds, 2.2)) { Group = verbs };
    }

    private Question Letters(Verb verb, int index, double seconds) =>
        new(index, QuizModes.Letters, InputKinds.Letters, verb, verb.Meanings[0], T("Remets les lettres dans l'ordre", "Put the letters in order"),
            [[verb.Base]], Shuffled(verb.Base.Select(c => c.ToString())), Scale(seconds, 1.5));

    private Question WordOrder(Verb verb, int index, double seconds) =>
        new(index, QuizModes.Order, InputKinds.Order, verb, $"{verb.Base} : {verb.Meanings[0]}", T("Remets la phrase dans l'ordre", "Put the sentence in order"),
            [[verb.Example]], Shuffled(WordTiles().Split(verb.Example)), Scale(seconds, 2));

    private Question SpotTense(Verb verb, Tense tense, Rank rank, int index, double seconds)
    {
        var (example, subject) = Sentence(verb, tense);
        // Un temps qui donnerait la même forme (« I put » au présent et au prétérit) n'est jamais proposé.
        var others = TensesUpTo(rank.Id).Concat(data.Tenses).Distinct()
            .Where(t => t != tense && !Affirmative(verb, t, subject).Contains(example.Verb)).ToList();
        var near = others.Take(Math.Max(3, TensesUpTo(rank.Id).Count - 1)).ToArray();
        random.Shuffle(near);
        return new Question(index, QuizModes.Tense, InputKinds.Choice, verb, example.Before + example.Verb + example.After, T("À quel temps est cette phrase ?", "Which tense is this sentence in?"),
            [[tense.Name]], Shuffled(near.Take(3).Select(t => t.Name).Append(tense.Name)), Scale(seconds, 1.3), tense);
    }

    /// <summary>La bonne phrase au milieu de fautes classiques : mauvais accord, mauvaise forme du verbe.</summary>
    private Question Proofread(Verb verb, Tense tense, int index, double seconds)
    {
        var (example, subject) = Sentence(verb, tense);
        var wrong = Mistakes(verb, tense, subject).ToArray();
        random.Shuffle(wrong);
        string Full(string group) => Conjugator.Attach(example.Before, group) + example.After;
        return new Question(index, QuizModes.Proof, InputKinds.Choice, verb, T("Quelle phrase est correcte ?", "Which sentence is correct?"), $"{tense.Name} ({tense.LocalName})",
            [[Full(example.Verb)]], Shuffled(wrong.Take(3).Select(Full).Append(Full(example.Verb))), Scale(seconds, 1.8), tense);
    }

    /// <summary>Groupes verbaux faux à coup sûr : aucun n'est correct pour ce sujet, à aucun temps.</summary>
    public List<string> Mistakes(Verb verb, Tense tense, string subject)
    {
        if (IsFrench) return FrenchMistakes(verb, tense, subject);
        var right = Affirmative(verb, tense, subject)[0];
        var cut = right.LastIndexOf(' ') + 1;
        var auxiliary = right[..cut];
        // « is seen », « had been seen » : le passif est correct, on ne le propose pas comme faute.
        var passive = auxiliary.TrimEnd().Split(' ')[^1] is "am" or "is" or "are" or "was" or "were" or "be" or "been";
        var forms = new[] { verb.Base, verb.ThirdPerson, verb.Past[0], verb.Gerund[0], verb.Participle[0] }.Where(f => !passive || !verb.Participle.Contains(f));
        var valid = data.Tenses.SelectMany(t => Affirmative(verb, t, subject)).ToHashSet();
        return Conjugator.Subjects.Select(s => Affirmative(verb, tense, s)[0]).Concat(forms.Select(f => auxiliary + f))
            .Where(g => !valid.Contains(g)).Distinct().ToList();
    }

    /// <summary>Mauvais accord, mauvais auxiliaire, infinitif à la place du participe.</summary>
    private List<string> FrenchMistakes(Verb verb, Tense tense, string subject)
    {
        var infinitive = FrenchConjugator.Infinitive(verb);
        List<Verb> altered = !FrenchConjugator.IsCompound(tense.Id) ? []
            : verb.Pronominal ? [verb with { Participle = [infinitive] }]
            : [verb with { Participle = [infinitive] }, verb with { Etre = !verb.Etre }];
        var valid = data.Tenses.SelectMany(t => Affirmative(verb, t, subject)).ToHashSet();
        return Conjugator.Subjects.Select(s => Affirmative(verb, tense, s)[0]).Concat(altered.Select(v => Affirmative(v, tense, subject)[0]))
            .Where(g => !valid.Contains(g)).Distinct().ToList();
    }

    private static List<string> Affirmative(Verb verb, Tense tense, string subject) =>
        Conjugator.Conjugate(verb, tense.Id, subject, VerbForms.Affirmative).Select(s => Conjugator.WithoutSubject(s, subject)).ToList();

    private (TenseExampleDto Example, string Subject) Sentence(Verb verb, Tense tense)
    {
        var subject = verb.Actor is null ? Pick(Conjugator.Subjects) : Conjugator.ActorSubject;
        return (ExampleMaker.Create(verb, tense, subject), subject);
    }

    /// <summary>Mélange, en évitant de retomber sur l'ordre de départ.</summary>
    private List<string> Shuffled(IEnumerable<string> items)
    {
        var start = items.ToArray();
        var mixed = start.ToArray();
        for (var i = 0; i < 10 && mixed.SequenceEqual(start); i++) random.Shuffle(mixed);
        return [.. mixed];
    }

    private List<string> Choices(Verb verb, Func<Verb, string> label, IReadOnlyList<string>? excluded = null)
    {
        var target = RankIndex(verb.Rank);
        var others = data.Verbs
            .Where(v => v != verb && Math.Abs(RankIndex(v.Rank) - target) <= 1 && !AnswerChecker.SharesTranslation(v, verb) && excluded?.Contains(v.Base) != true)
            .Select(label).Distinct().ToArray();
        random.Shuffle(others);
        var choices = others.Take(3).Append(label(verb)).ToArray();
        random.Shuffle(choices);
        return [.. choices];
    }

    private double VerbWeight(Player player, Verb verb, Rank rank, int learning)
    {
        var weight = verb.Rank == rank.Id ? 3.0 : 1.0;
        if (!player.Mastery.TryGetValue(verb.Id, out var m)) return learning >= LearningAtOnce ? weight * 0.25 : weight;
        if (m.IsDue(progression.Today)) return weight + 4 + (m.Interval == 0 && m.Wrong > 0 ? 3 : 0);
        return m.Score >= Recall.Max ? weight * 0.1 : weight;
    }

    /// <summary>Un temps souvent raté revient plus souvent ; un temps jamais essayé compte comme moyen.</summary>
    private static double TenseWeight(Player player, Tense tense)
    {
        var record = player.Skills.GetValueOrDefault(tense.Id) ?? new SkillRecord();
        return 1 + 4.0 * (record.Wrong + 1) / (record.Correct + record.Wrong + 2);
    }

    private T PickWeighted<T>(IReadOnlyList<T> items, Func<T, double> weightOf)
    {
        var weights = items.Select(weightOf).ToList();
        var roll = random.NextDouble() * weights.Sum();
        for (var i = 0; i < items.Count; i++)
            if ((roll -= weights[i]) < 0) return items[i];
        return items[^1];
    }

    private T Pick<T>(params T[] options) => options[random.Next(options.Length)];
    private static int Scale(double seconds, double factor) => (int)Math.Round(seconds * factor);

    /// <summary>Le français met une espace avant « ? » : le signe reste avec son mot.</summary>
    [GeneratedRegex(@" (?![?!:;])")] private static partial Regex WordTiles();
    [GeneratedRegex(@"\p{L}+")] private static partial Regex Words();
}
