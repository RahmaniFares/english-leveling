using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Mappings;
using EnglishLeveling.Domain;
using EnglishLeveling.Domain.Entities;
using static EnglishLeveling.Domain.Learning;

namespace EnglishLeveling.Application.Services;

public sealed class PlayerService(
    IPlayerRepository players, IGameDataRepository data, Progression progression, QuestionFactory questions) : IPlayerService
{
    public Task<PlayerDto> GetAsync(CancellationToken ct) => UpdateAsync(_ => { }, ct);

    public async Task<IReadOnlyList<LanguageDto>> GetLanguagesAsync(CancellationToken ct)
    {
        var saves = (await players.GetAllAsync(ct)).Where(s => s.Player.Name.Length > 0).ToDictionary(s => s.Language);
        return Learning.All.Select(id => saves.TryGetValue(id, out var s)
            ? new LanguageDto(id, true, s.Player.Name, s.Player.Level, s.Player.Rank, s.Player.TotalXp, s.Player.Streak, s.SavedAt)
            : new LanguageDto(id, false, "", 1, "E", 0, 0, null)).ToList();
    }

    public Task<PlayerDto> AwakenAsync(string name, CancellationToken ct) => UpdateAsync(p => p.Name = name.Trim(), ct);

    public Task<PlayerDto> SpendStatPointsAsync(string stat, int count, CancellationToken ct) => UpdateAsync(p =>
    {
        if (p.StatPoints < count) throw new ConflictException(T("Pas assez de points de statistiques.", "Not enough stat points."));
        p.StatPoints -= count;
        p.Stats[stat] = p.Stat(stat) + count;
    }, ct);

    public Task<PlayerDto> EquipTitleAsync(string title, CancellationToken ct) => UpdateAsync(p =>
    {
        if (!data.Achievements.Any(a => a.Title == title && p.Achievements.ContainsKey(a.Id)))
            throw new ConflictException(T("Ce titre n'est pas encore débloqué.", "This title is not unlocked yet."));
        p.Title = title;
    }, ct);

    public Task<PlayerDto> DismissNoticeAsync(CancellationToken ct) => UpdateAsync(p => p.Notice = null, ct);

    public async Task<PlayerDto> ResetAsync(CancellationToken ct)
    {
        await players.ResetAsync(ct);
        return await GetAsync(ct);
    }

    private Task<PlayerDto> UpdateAsync(Action<Player> action, CancellationToken ct) => players.UpdateAsync(p =>
    {
        progression.RollDay(p);
        action(p);
        return p.ToDto(data, progression, questions);
    }, ct);
}
