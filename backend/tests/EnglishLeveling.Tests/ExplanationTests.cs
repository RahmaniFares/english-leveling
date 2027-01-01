using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Application.Services;

namespace EnglishLeveling.Tests;

public sealed class ExplanationTests(LanguageTests.SharedWorld shared) : IClassFixture<LanguageTests.SharedWorld>
{
    private readonly TestWorld _world = shared.World;

    private Question Ask(string type, string verbId, string tenseId = "", string subject = "she", string form = "affirmative")
    {
        var verb = _world.Data.Verbs.Single(v => v.Id == verbId);
        var tense = _world.Data.Tenses.FirstOrDefault(t => t.Id == tenseId);
        List<List<string>> accepted = type switch
        {
            QuizModes.Irregular => [verb.Past, verb.Participle],
            QuizModes.Conjugation => [Conjugator.Conjugate(verb, tenseId, subject, form)],
            QuizModes.EnFr => [verb.Meanings],
            _ => [[verb.Base]]
        };
        return new Question(0, type, InputKinds.Text, verb, "", "", accepted, [], 0, tense, subject, form);
    }

    private string? Mistake(Question q, params string[] answers) => new MistakeExplainer(_world.Data).Explain(q, answers).Mistake;

    [Theory]
    [InlineData("sing", "sing", "sang", "« sing » est la base verbale, pas le prétérit. « sang » est le prétérit, pas le participe passé.")]
    [InlineData("sing", "sung", "sang", "Tu as inversé")]
    [InlineData("sing", "sang", "sang", "Ton prétérit « sang » est juste. « sang » est le prétérit, pas")]
    [InlineData("take", "taked", "taken", "on n'ajoute pas -ed. Ton participe passé « taken » est juste.")]
    [InlineData("bring", "brougt", "brought", "ça s'écrit « brought »")]
    [InlineData("say", "saw", "said", "to see (voir)")]
    public void Explains_irregular_verbs(string verb, string past, string participle, string expected) =>
        Assert.Contains(expected, Mistake(Ask(QuizModes.Irregular, verb), past, participle));

    [Theory]
    [InlineData("sing", "drink → drank → drunk")]
    [InlineData("know", "Même modèle : grow → grew → grown")]
    [InlineData("put", "identiques")]
    [InlineData("read", "« red »")]
    public void Shows_the_verb_pattern(string verb, string expected)
    {
        var rules = new MistakeExplainer(_world.Data).Explain(Ask(QuizModes.Irregular, verb), []).Rules;
        Assert.Contains(expected, rules[^1].Replace("blow → blew → blown ; ", ""));
    }

    [Theory]
    [InlineData("go", "present-perfect", "she", "affirmative", "she has went", "Après have, has ou had, il faut le participe passé : gone")]
    [InlineData("go", "present-perfect", "she", "affirmative", "she have gone", "l'accord avec « she »")]
    [InlineData("go", "present-perfect", "she", "affirmative", "she went", "est du Past Simple")]
    [InlineData("go", "present-perfect", "she", "affirmative", "she gone", "Il manque l'auxiliaire « has »")]
    [InlineData("go", "present-perfect", "she", "affirmative", "he has gone", "le sujet demandé est « she »")]
    [InlineData("work", "present-simple", "she", "affirmative", "she work", "l'accord avec « she »")]
    [InlineData("go", "past-simple", "he", "negative", "he didn't went", "Après « did », le verbe reste à la base verbale : go, pas went")]
    [InlineData("go", "past-simple", "he", "affirmative", "he goed", "on n'ajoute pas -ed")]
    [InlineData("go", "past-simple", "he", "interrogative", "he did go?", "« did » passe avant « he »")]
    [InlineData("go", "past-simple", "he", "negative", "he went", "on te demande une négation")]
    [InlineData("go", "future-simple", "he", "affirmative", "he will goes", "Après « will »")]
    [InlineData("run", "present-continuous", "I", "affirmative", "I am run", "le verbe prend -ing : running")]
    [InlineData("run", "present-continuous", "I", "affirmative", "I am runing", "vérifie l'orthographe")]
    [InlineData("be", "past-simple", "they", "affirmative", "they was", "l'accord avec « they »")]
    public void Explains_conjugation(string verb, string tense, string subject, string form, string given, string expected) =>
        Assert.Contains(expected, Mistake(Ask(QuizModes.Conjugation, verb, tense, subject, form), given));

    [Theory]
    [InlineData("en-fr", "eat", "boire", "« boire » se dit plutôt to drink")]
    [InlineData("en-fr", "eat", "zzz", "ne fait pas partie des sens de to eat")]
    [InlineData("fr-en", "eat", "drink", "« to drink » veut dire boire")]
    [InlineData("fr-en", "eat", "ate", "On te demande la base verbale : eat")]
    [InlineData("fr-en", "think", "thinc", "ça s'écrit « think »")]
    public void Explains_translations(string type, string verb, string given, string expected) =>
        Assert.Contains(expected, Mistake(Ask(type, verb), given));

    [Fact]
    public void A_timeout_gives_the_rule_without_blaming_an_answer()
    {
        var explanation = new MistakeExplainer(_world.Data).Explain(Ask(QuizModes.Irregular, "sing"), []);
        Assert.Null(explanation.Mistake);
        Assert.Equal(3, explanation.Rules.Count);
    }

    [Fact]
    public void Every_question_can_be_explained()
    {
        foreach (var verb in _world.Data.Verbs)
        {
            Mistake(Ask(QuizModes.Irregular, verb.Id), "zzz", "zzz");
            foreach (var tense in _world.Data.Tenses)
                foreach (var form in new[] { "affirmative", "negative", "interrogative" })
                {
                    var explanation = new MistakeExplainer(_world.Data).Explain(Ask(QuizModes.Conjugation, verb.Id, tense.Id, "he", form), ["zzz"]);
                    Assert.Null(explanation.Mistake);
                    Assert.True(explanation.Rules.Count >= 2);
                }
        }
    }
}
