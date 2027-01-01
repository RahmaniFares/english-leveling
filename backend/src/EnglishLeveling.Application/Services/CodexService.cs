using EnglishLeveling.Application.Dtos.Codex;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Domain;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

public sealed class CodexService(IPlayerRepository players, IGameDataRepository data) : ICodexService
{
    public Task<IReadOnlyList<VerbDto>> GetVerbsAsync(CancellationToken ct) => players.UpdateAsync<IReadOnlyList<VerbDto>>(p =>
    {
        var soldiers = data.Ranks.ToDictionary(r => r.Id, r => r.Soldier);
        return data.Verbs.Select(v =>
        {
            var m = p.Mastery.GetValueOrDefault(v.Id);
            return new VerbDto(v.Id, v.Rank, v.Base, string.Join(" / ", v.Past), string.Join(" / ", v.Participle), v.Gerund[0],
                v.Irregular, v.Meanings, v.Example, m?.Score ?? 0, m?.Correct ?? 0, m?.Wrong ?? 0, m?.ExtractedOn is not null, soldiers[v.Rank]);
        }).ToList();
    }, ct);

    public VerbTableDto GetTable(string verbId)
    {
        var verb = data.Verbs.FirstOrDefault(v => v.Id == verbId) ?? throw new NotFoundException(T("Verbe inconnu.", "Unknown verb."));
        var she = Learning.IsFrench ? "elle" : "she";
        var tenses = data.Tenses.Where(t => !(t.Continuous && verb.Stative)).Select(t => new TenseTableDto(t.Name, t.LocalName,
            Conjugator.Subjects.Select(s => Show(t.Id, s, VerbForms.Affirmative)).ToList(),
            Show(t.Id, she, VerbForms.Negative), Conjugator.Supports(t.Id, VerbForms.Interrogative) ? Show(t.Id, she, VerbForms.Interrogative) : "")).ToList();
        return new VerbTableDto(verb.Id, verb.Base, verb.Stative && !Learning.IsFrench, tenses);

        string Show(string tenseId, string subject, string form) =>
            Conjugator.Display(Conjugator.Conjugate(verb, tenseId, subject, form)[0], form);
    }

    public Task<IReadOnlyList<TenseDto>> GetTensesAsync(CancellationToken ct) => players.UpdateAsync<IReadOnlyList<TenseDto>>(p => data.Tenses
        .Select(t => new TenseDto(t.Id, t.Rank, t.Name, t.LocalName, t.Formula, t.Usage, t.Example, t.ExampleMeaning, t.Tip,
            TenseDrill.Progress(p, t, data.Verbs))).ToList(), ct);
}
