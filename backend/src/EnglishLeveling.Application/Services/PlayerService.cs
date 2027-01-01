using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Exceptions;
using EnglishLeveling.Application.Interfaces.Repositories;
using EnglishLeveling.Application.Interfaces.Services;
using EnglishLeveling.Application.Mappings;
using EnglishLeveling.Domain.Entities;

namespace EnglishLeveling.Application.Services;

public sealed class PlayerService(
    IPlayerRepository players, IGameDataRepository data, Progression progression, QuestionFactory questions) : IPlayerService
{
    public Task<PlayerDto> GetAsync(CancellationToken ct) => UpdateAsync(_ => { }, ct);

    public Task<PlayerDto> AwakenAsync(string name, CancellationToken ct) => UpdateAsync(p => p.Name = name.Trim(), ct);

    public Task<PlayerDto> SpendStatPointsAsync(string stat, int count, CancellationToken ct) => UpdateAsync(p =>
    {
        if (p.StatPoints < count) throw new ConflictException("Pas assez de points de statistiques.");
        p.StatPoints -= count;
        p.Stats[stat] = p.Stat(stat) + count;
    }, ct);

    public Task<PlayerDto> EquipTitleAsync(string title, CancellationToken ct) => UpdateAsync(p =>
    {
        if (!data.Achievements.Any(a => a.Title == title && p.Achievements.ContainsKey(a.Id)))
            throw new ConflictException("Ce titre n'est pas encore débloqué.");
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
