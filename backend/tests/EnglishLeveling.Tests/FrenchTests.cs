using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

/// <summary>Apprendre le français : la grammaire, la correction des réponses et chaque type d'exercice.</summary>
public sealed class FrenchTests : IDisposable
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly string[] Forms = [VerbForms.Affirmative, VerbForms.Negative, VerbForms.Interrogative];
    private readonly TestWorld _world = new(language: Learning.French);
    public void Dispose() => _world.Dispose();

    private Verb Verb(string id) => _world.Data.Verbs.Single(v => v.Id == id);
    private Question Current(Guid id) => _world.Sessions.Find(id)!.Current;

    [Theory]
    [InlineData("manger", "present", "je", "affirmative", "je mange")]
    [InlineData("aimer", "present", "je", "affirmative", "j'aime")]
    [InlineData("habiter", "present", "je", "negative", "je n'habite pas")]
    [InlineData("aller", "passe-compose", "elle", "affirmative", "elle est allée")]
    [InlineData("aller", "passe-compose", "ils", "negative", "ils ne sont pas allés")]
    [InlineData("avoir", "passe-compose", "je", "affirmative", "j'ai eu")]
    [InlineData("se-lever", "present", "je", "negative", "je ne me lève pas")]
    [InlineData("se-lever", "passe-compose", "nous", "negative", "nous ne nous sommes pas levés")]
    [InlineData("s-habiller", "passe-compose", "tu", "affirmative", "tu t'es habillé")]
    [InlineData("se-lever", "futur-proche", "je", "negative", "je ne vais pas me lever")]
    [InlineData("s-habiller", "passe-recent", "elle", "affirmative", "elle vient de s'habiller")]
    [InlineData("arriver", "passe-recent", "il", "affirmative", "il vient d'arriver")]
    [InlineData("manger", "present", "il", "interrogative", "est-ce qu'il mange")]
    [InlineData("venir", "subjonctif-present", "il", "affirmative", "qu'il vienne")]
    [InlineData("etre", "subjonctif-present", "nous", "negative", "que nous ne soyons pas")]
    [InlineData("finir", "conditionnel-passe", "vous", "affirmative", "vous auriez fini")]
    [InlineData("partir", "plus-que-parfait", "elles", "affirmative", "elles étaient parties")]
    [InlineData("naitre", "passe-simple", "il", "affirmative", "il naquit")]
    [InlineData("s-asseoir", "passe-compose", "elle", "affirmative", "elle s'est assise")]
    [InlineData("s-asseoir", "passe-compose", "ils", "affirmative", "ils se sont assis")]
    [InlineData("mourir", "futur-anterieur", "elle", "affirmative", "elle sera morte")]
    [InlineData("comprendre", "passe-anterieur", "ils", "affirmative", "ils eurent compris")]
    public void Conjugates(string verb, string tense, string subject, string form, string expected) =>
        Assert.Equal(expected, Conjugator.Conjugate(Verb(verb), tense, subject, form)[0]);

    [Theory]
    [InlineData("manger", "present", "il", "Mange-t-il ?")]
    [InlineData("aller", "futur-proche", "tu", "Vas-tu aller ?")]
    [InlineData("se-lever", "passe-compose", "elle", "s'est-elle levée ?")]
    [InlineData("vaincre", "present", "il", "vainc-t-il")]
    [InlineData("prendre", "present", "il", "prend-il ?")]
    [InlineData("pouvoir", "present", "je", "Puis-je ?")]
    [InlineData("manger", "present", "il", "est ce qu’il mange")]
    public void Accepts_both_kinds_of_questions(string verb, string tense, string subject, string given) =>
        Assert.True(Check(given, verb, tense, subject, VerbForms.Interrogative).Correct);

    [Theory]
    [InlineData("J'ai mangé.", true, false)]
    [InlineData("ai mangé", true, false)]
    [InlineData("J’ai mangé", true, false)]
    [InlineData("j'ai mange", false, false)] // l'accent final change le temps
    [InlineData("je ai mangé", false, false)]
    [InlineData("tu as mangé", false, false)]
    [InlineData("je suis mangé", false, false)]
    [InlineData("", false, false)]
    public void Checks_compound_past(string given, bool ok, bool note)
    {
        var result = Check(given, "manger", "passe-compose", "je", VerbForms.Affirmative);
        Assert.Equal((ok, note), (result.Correct, result.Note is not null));
    }

    [Theory]
    [InlineData("se-lever", "present", "je", "je me leve", true)]
    [InlineData("espérer", "futur-simple", "tu", "tu espèreras", true)]
    [InlineData("payer", "present", "je", "je paye", false)]
    [InlineData("s-asseoir", "present", "je", "je m'assois", false)]
    [InlineData("aller", "passe-compose", "je", "je suis allée", false)]
    [InlineData("aller", "passe-compose", "vous", "vous êtes allé", false)]
    [InlineData("venir", "subjonctif-present", "tu", "tu viennes", false)]
    public void Accepts_every_correct_spelling(string verb, string tense, string subject, string given, bool note)
    {
        var id = verb.Replace("é", "e");
        var result = Check(given, id, tense, subject, VerbForms.Affirmative);
        Assert.Equal((true, note), (result.Correct, result.Note is not null));
    }

    private CheckResult Check(string given, string verb, string tense, string subject, string form) =>
        AnswerChecker.CheckConjugation(given, Conjugator.Conjugate(Verb(verb), tense, subject, form), subject, form);

    [Fact]
    public void Every_verb_has_full_tables_and_every_sentence_is_accepted()
    {
        Assert.Equal(_world.Data.Verbs.Count, _world.Data.Verbs.Select(v => v.Id).Distinct().Count());
        foreach (var verb in _world.Data.Verbs)
        {
            Assert.All(new[] { verb.Forms!.Present, verb.Forms.Imperfect, verb.Forms.Future, verb.Forms.Conditional, verb.Forms.Subjunctive, verb.Forms.PastHistoric },
                row => Assert.Equal(6, row.Count(f => f.Length > 0)));
            foreach (var tense in _world.Data.Tenses)
                foreach (var subject in Conjugator.Subjects)
                    foreach (var form in Forms.Where(f => Conjugator.Supports(tense.Id, f)))
                    {
                        var all = Conjugator.Conjugate(verb, tense.Id, subject, form);
                        foreach (var sentence in all)
                        {
                            Assert.DoesNotMatch(@"\b(je|ne|me|te|se|de|que) [aeiouhéèêâ]|['-] |  ", sentence.Replace("-je ", "-"));
                            Assert.True(AnswerChecker.CheckConjugation(Conjugator.Display(sentence, form), all, subject, form) is { Correct: true, Note: null }, sentence);
                        }
                    }
        }
    }

    [Theory]
    [InlineData("penser", "think", true, false)]
    [InlineData("penser", "to think", true, false)]
    [InlineData("comprendre", "understnad", true, true)]
    [InlineData("connaitre", "to know", true, false)]
    [InlineData("manger", "drink", false, false)]
    [InlineData("manger", "", false, false)]
    public void Checks_english_meanings(string verb, string given, bool ok, bool note)
    {
        var result = AnswerChecker.CheckMeaning(given, Verb(verb).Meanings, _world.Data.Verbs.SelectMany(v => v.Meanings));
        Assert.Equal((ok, note), (result.Correct, result.Note is not null));
    }

    [Theory]
    [InlineData("etre", "etre", true, true)]
    [InlineData("se-lever", "se lever", true, false)]
    [InlineData("se-lever", "lever", true, true)]
    [InlineData("se-battre", "battre", false, false)] // un autre verbe du jeu
    [InlineData("manger", "manjer", false, false)]
    public void Checks_french_verbs(string verb, string given, bool ok, bool note)
    {
        var result = AnswerChecker.CheckWord(given, [Verb(verb).Base], _world.Data.Verbs.Select(v => v.Base).Where(b => b != Verb(verb).Base));
        Assert.Equal((ok, note), (result.Correct, result.Note is not null));
    }

    [Theory]
    [InlineData("present", "je", "affirmative", "manger", "je manges", "ending does not match")]
    [InlineData("present", "je", "affirmative", "aimer", "je aime", "lose their e")]
    [InlineData("present", "je", "negative", "manger", "je mange pas", "“ne”")]
    [InlineData("present", "je", "negative", "manger", "je ne mange", "“pas”")]
    [InlineData("present", "tu", "affirmative", "manger", "je mange", "the subject here is “tu”")]
    [InlineData("present", "tu", "interrogative", "manger", "tu manges ?", "statement")]
    [InlineData("present", "nous", "affirmative", "se-lever", "nous levons", "reflexive")]
    [InlineData("present", "nous", "affirmative", "manger", "nous manger", "infinitive")]
    [InlineData("passe-compose", "elle", "affirmative", "aller", "elle a allé", "use être")]
    [InlineData("passe-compose", "elle", "affirmative", "aller", "elle est allé", "agrees with the subject")]
    [InlineData("passe-compose", "je", "affirmative", "manger", "je suis mangé", "uses avoir")]
    [InlineData("passe-compose", "je", "affirmative", "manger", "j'ai manger", "past participle")]
    [InlineData("passe-compose", "je", "affirmative", "manger", "j'ai mange", "past participle")]
    [InlineData("imparfait", "il", "affirmative", "manger", "il mangea", "Passé simple")]
    [InlineData("futur-simple", "il", "affirmative", "travailler", "il travailera", "spelling")]
    public void Explains_the_mistake(string tense, string subject, string form, string verb, string given, string expected)
    {
        var t = _world.Questions.FindTense(tense);
        var q = new Question(0, QuizModes.Conjugation, InputKinds.Text, Verb(verb), "", "",
            [Conjugator.Conjugate(Verb(verb), tense, subject, form)], [], 0, t, subject, form);
        Assert.False(AnswerChecker.CheckConjugation(given, q.Accepted[0], subject, form).Correct);
        var explained = new MistakeExplainer(_world.Data).Explain(q, [given]);
        Assert.Contains(expected, explained.Mistake);
        Assert.All(explained.Rules, r => Assert.DoesNotContain("  ", r));
    }

    [Fact]
    public void Wrong_sentences_are_wrong_in_every_tense()
    {
        foreach (var verb in _world.Data.Verbs)
            foreach (var tense in _world.Data.Tenses)
                foreach (var subject in Conjugator.Subjects)
                {
                    var mistakes = _world.Questions.Mistakes(verb, tense, subject);
                    Assert.True(mistakes.Count >= 3, $"{verb.Base} {tense.Id} {subject}");
                    var valid = _world.Data.Tenses.SelectMany(t => Conjugator.Conjugate(verb, t.Id, subject, VerbForms.Affirmative))
                        .Select(s => Conjugator.WithoutSubject(s, subject)).ToHashSet();
                    Assert.DoesNotContain(mistakes, valid.Contains);
                }
    }

    [Fact]
    public void Every_exercise_has_one_right_answer_and_a_gap_is_always_found()
    {
        foreach (var verb in _world.Data.Verbs)
        {
            var (gap, accepted) = QuestionFactory.Gap(verb);
            Assert.Contains("___", gap);
            Assert.Single(accepted);
        }
        foreach (var type in QuizModes.Exercises.Append(QuizModes.Mime))
            for (var i = 0; i < 300; i++)
            {
                var q = _world.Questions.Create(new Player(), type, _world.Data.Ranks[i % 6], null, [], i, null, true);
                if (q.Input != InputKinds.Choice) continue;
                Assert.Equal(q.Choices.Count, q.Choices.Distinct().Count());
                Assert.True(q.Choices.Count == (type == "truth" ? 2 : 4) || type == "tense", $"{type} {q.Verb.Base} {string.Join('|', q.Choices)}");
                Assert.Single(q.Choices, q.Accepted[0].Contains);
            }
    }

    [Fact]
    public void Examples_read_like_real_sentences()
    {
        foreach (var verb in _world.Data.Verbs)
            foreach (var tense in _world.Data.Tenses)
                foreach (var subject in verb.Actor is null ? Conjugator.Subjects : [Conjugator.ActorSubject])
                {
                    var e = ExampleMaker.Create(verb, tense, subject);
                    var text = e.Before + e.Verb + e.After;
                    Assert.DoesNotContain('{', text);
                    Assert.DoesNotContain("  ", text);
                    Assert.DoesNotMatch(@"\b([Jj]e|que) [aeiouéêâ]|' ", text);
                }
        Assert.Equal("Il se peut que le lac ait gelé complètement.", Text("geler", "subjonctif-passe", "il"));
        Assert.Equal("Quand j'eus fait mes devoirs, la nuit tomba.", Text("faire", "passe-anterieur", "je"));
        Assert.Equal("Demain, elles surmonteront leur peur.", Text("surmonter", "futur-simple", "elles"));

        string Text(string verb, string tense, string subject)
        {
            var e = ExampleMaker.Create(Verb(verb), _world.Questions.FindTense(tense), subject);
            return e.Before + e.Verb + e.After;
        }
    }

    [Fact]
    public void A_drill_covers_every_verb_form_and_person()
    {
        foreach (var tense in _world.Data.Tenses)
        {
            var cases = TenseDrill.Cases(tense, _world.Data.Verbs);
            var forms = Forms.Where(f => Conjugator.Supports(tense.Id, f)).ToList();
            Assert.Equal(_world.Data.Verbs.Count * (forms.Count + (tense.Id == "present" ? 2 : 0)), cases.Count);
            Assert.Equal(cases.Count, cases.Select(c => (c.Verb.Id, c.Bit)).Distinct().Count());
            foreach (var form in forms)
                Assert.Equal(Conjugator.Subjects.Order(), cases.Where(c => c.Form == form).SelectMany(c => c.Subjects).Distinct().Order());
        }
    }

    [Fact]
    public async Task A_right_answer_is_accepted_in_every_mode_and_a_wrong_one_is_explained_in_english()
    {
        await _world.Players.UpdateAsync(p => p.Rank = "S");
        foreach (var mode in new[] { "arcade", "boss", "mixed", "mime", "irregular", "dictation", "conjugation", "tower" })
            for (var round = 0; round < 4; round++)
            {
                var state = await _world.Quiz.StartAsync(new StartQuizRequest(mode == "boss" ? "arcade" : mode, "S", null, true), Ct);
                for (var i = 0; i < 14; i++)
                {
                    var q = Current(state.SessionId);
                    var answers = q.Input == InputKinds.Choice ? [q.Choices.Single(q.Accepted[0].Contains)] : q.Accepted.Select(a => a[0]).ToList();
                    var result = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(q.Index, answers), Ct);
                    Assert.True(result is { Correct: true, Note: null }, $"{q.Type} {q.Verb.Base} {string.Join('/', answers)} {result.Note}");
                }
                var last = await _world.Quiz.AnswerAsync(state.SessionId, new AnswerRequest(14, Current(state.SessionId).Accepted.Select(_ => "zzz").ToList()), Ct);
                Assert.False(last.Correct);
                Assert.All(last.Explanation!.Rules.Append(last.Explanation.Mistake ?? ""), r => Assert.DoesNotContain("«", r));
            }
    }

    [Fact]
    public async Task Each_language_keeps_its_own_progress()
    {
        await _world.Player.AwakenAsync("Jin", Ct);
        await _world.Players.UpdateAsync(p => p.TotalXp = 500);
        Learning.Current = Learning.English;
        Assert.Equal(("", 0), (await _world.Player.GetAsync(Ct)) is var en ? (en.Name, en.TotalXp) : default);
        await _world.Player.AwakenAsync("Sung", Ct);
        var languages = await _world.Player.GetLanguagesAsync(Ct);
        Assert.Equal([("en", "Sung", 0), ("fr", "Jin", 500)], languages.Select(l => (l.Id, l.Name, l.TotalXp)));
        await _world.Player.ResetAsync(Ct);
        Learning.Current = Learning.French;
        Assert.Equal(500, (await _world.Player.GetAsync(Ct)).TotalXp);
    }

    [Fact]
    public async Task A_fight_stays_in_its_language()
    {
        var state = await _world.Quiz.StartAsync(new StartQuizRequest("mixed", "E", null), Ct);
        Learning.Current = Learning.English;
        Assert.Null(_world.Sessions.Find(state.SessionId));
    }
}
