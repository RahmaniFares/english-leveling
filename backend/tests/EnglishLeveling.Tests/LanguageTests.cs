using EnglishLeveling.Application.Services;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Tests;

public sealed class LanguageTests(LanguageTests.SharedWorld shared) : IClassFixture<LanguageTests.SharedWorld>
{
    // Lecture seule : un seul monde suffit pour toute la classe.
    public sealed class SharedWorld : IDisposable
    {
        public TestWorld World { get; } = new();
        public void Dispose() => World.Dispose();
    }

    private readonly TestWorld _world = shared.World;
    private Verb Verb(string id) => _world.Data.Verbs.Single(v => v.Id == id);

    [Theory]
    [InlineData("go", "present-simple", "he", "affirmative", "he goes")]
    [InlineData("go", "present-simple", "he", "negative", "he does not go")]
    [InlineData("go", "present-simple", "he", "interrogative", "does he go")]
    [InlineData("be", "present-simple", "I", "affirmative", "I am")]
    [InlineData("be", "present-simple", "they", "interrogative", "are they")]
    [InlineData("be", "past-simple", "she", "negative", "she was not")]
    [InlineData("be", "past-simple", "we", "affirmative", "we were")]
    [InlineData("be", "present-perfect", "she", "affirmative", "she has been")]
    [InlineData("have", "present-simple", "she", "affirmative", "she has")]
    [InlineData("study", "present-simple", "she", "affirmative", "she studies")]
    [InlineData("write", "past-simple", "I", "affirmative", "I wrote")]
    [InlineData("write", "past-simple", "I", "negative", "I did not write")]
    [InlineData("run", "present-continuous", "they", "affirmative", "they are running")]
    [InlineData("lie", "past-continuous", "he", "interrogative", "was he lying")]
    [InlineData("win", "near-future", "we", "affirmative", "we are going to win")]
    [InlineData("break", "present-perfect", "he", "interrogative", "has he broken")]
    [InlineData("take", "past-perfect", "you", "negative", "you had not taken")]
    [InlineData("eat", "conditional-perfect", "she", "affirmative", "she would have eaten")]
    [InlineData("eat", "conditional-perfect", "she", "interrogative", "would she have eaten")]
    [InlineData("work", "present-perfect-continuous", "she", "affirmative", "she has been working")]
    [InlineData("fly", "future-continuous", "I", "negative", "I will not be flying")]
    [InlineData("fly", "future-perfect", "I", "affirmative", "I will have flown")]
    [InlineData("wait", "past-perfect-continuous", "they", "interrogative", "had they been waiting")]
    public void Conjugates(string verb, string tense, string subject, string form, string expected) =>
        Assert.Equal(expected, Conjugator.Conjugate(Verb(verb), tense, subject, form)[0]);

    [Fact]
    public void Every_verb_conjugates_in_every_tense()
    {
        foreach (var verb in _world.Data.Verbs)
            foreach (var tense in _world.Data.Tenses)
                foreach (var form in new[] { "affirmative", "negative", "interrogative" })
                    Assert.NotEmpty(Conjugator.Conjugate(verb, tense.Id, "he", form));
    }

    [Theory]
    [InlineData("she's gone", true)]
    [InlineData("She has gone.", true)]
    [InlineData("has gone", true)]
    [InlineData("  HAS   GONE ", true)]
    [InlineData("she has went", false)]
    [InlineData("gone", false)]
    [InlineData("he has gone", false)]
    [InlineData("", false)]
    public void Checks_present_perfect(string given, bool ok) =>
        Assert.Equal(ok, AnswerChecker.CheckConjugation(given, ["she has gone"], "she", "affirmative").Correct);

    [Theory]
    [InlineData("I'd have gone", "I would have gone", "I", "affirmative")]
    [InlineData("he won’t go", "he will not go", "he", "negative")]
    [InlineData("doesnt go", "he does not go", "he", "negative")]
    [InlineData("I'm not going", "I am not going", "I", "negative")]
    [InlineData("Does he go?", "does he go", "he", "interrogative")]
    public void Accepts_contractions(string given, string expected, string subject, string form) =>
        Assert.True(AnswerChecker.CheckConjugation(given, [expected], subject, form).Correct);

    [Fact]
    public void Question_word_order_matters() =>
        Assert.False(AnswerChecker.CheckConjugation("he does go", ["does he go"], "he", "interrogative").Correct);

    [Theory]
    [InlineData("think", "penser", true, false)]
    [InlineData("think", "Réfléchir", true, false)]
    [InlineData("think", "reflechir", true, true)]
    [InlineData("understand", "compredre", true, true)]
    [InlineData("take", "prendre, emporter", true, false)]
    [InlineData("take", "prendre, manger", false, false)]
    [InlineData("sit", "asseoir", true, false)]
    [InlineData("break", "passer", false, false)] // casser / passer : un autre verbe, pas une faute de frappe
    [InlineData("eat", "boire", false, false)]
    [InlineData("eat", "", false, false)]
    public void Checks_french(string verb, string given, bool ok, bool hasNote)
    {
        var result = AnswerChecker.CheckFrench(given, Verb(verb).Meanings, _world.Data.Verbs.SelectMany(v => v.Meanings));
        Assert.Equal((ok, hasNote), (result.Correct, result.Note is not null));
    }

    [Theory]
    [InlineData("to go", true)]
    [InlineData("Go", true)]
    [InlineData("goo", false)]
    public void Checks_english(string given, bool ok) => Assert.Equal(ok, AnswerChecker.CheckEnglish(given, ["go"]).Correct);
}
