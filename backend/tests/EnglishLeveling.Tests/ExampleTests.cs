using EnglishLeveling.Application.Services;

namespace EnglishLeveling.Tests;

public sealed class ExampleTests(LanguageTests.SharedWorld shared) : IClassFixture<LanguageTests.SharedWorld>
{
    private readonly TestWorld _world = shared.World;

    [Theory]
    [InlineData("break", "past-perfect", "she", "By then, she had broken a glass.")]
    [InlineData("do", "present-continuous", "he", "Right now, he is doing his homework.")]
    [InlineData("shine", "present-simple", "it", "Sometimes, the sun shines brightly.")]
    [InlineData("know", "present-simple", "she", "She knows the answer.")]
    [InlineData("eat", "near-future", "I", "I am going to eat an apple.")]
    [InlineData("arise", "present-perfect", "it", "A problem has arisen.")]
    public void Builds_a_natural_sentence(string verb, string tense, string subject, string expected)
    {
        var e = ExampleMaker.Create(_world.Data.Verbs.Single(v => v.Id == verb), _world.Data.Tenses.Single(t => t.Id == tense), subject);
        Assert.Equal(expected, e.Before + e.Verb + e.After);
    }

    [Fact]
    public void Every_verb_has_examples_in_several_tenses()
    {
        var random = new Random(1);
        foreach (var verb in _world.Data.Verbs)
        {
            Assert.True(verb.Context.Length > 0 || verb.Actor is not null, verb.Id);
            var examples = Enumerable.Range(0, 40).Select(_ => ExampleMaker.Create(verb, _world.Data.Tenses, random)).ToList();
            Assert.True(examples.Select(e => e.Tense).Distinct().Count() >= 5, verb.Id);
            Assert.DoesNotContain(examples, e => e.After.Contains('{'));
            if (verb.Stative || verb.Punctual) Assert.DoesNotContain(examples, e => e.Tense.Contains("Continuous"));
        }
    }
}
