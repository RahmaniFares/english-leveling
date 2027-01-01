using EnglishLeveling.Application.Dtos.Codex;
using EnglishLeveling.Application.Dtos.Courses;
using EnglishLeveling.Application.Dtos.Gifts;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Dtos.Shop;

namespace EnglishLeveling.Application.Interfaces.Services;

public interface IPlayerService
{
    Task<PlayerDto> GetAsync(CancellationToken ct);
    /// <summary>Progression dans chaque langue, commencée ou non.</summary>
    Task<IReadOnlyList<LanguageDto>> GetLanguagesAsync(CancellationToken ct);
    Task<PlayerDto> AwakenAsync(string name, CancellationToken ct);
    Task<PlayerDto> SpendStatPointsAsync(string stat, int count, CancellationToken ct);
    Task<PlayerDto> EquipTitleAsync(string title, CancellationToken ct);
    Task<PlayerDto> DismissNoticeAsync(CancellationToken ct);
    Task<PlayerDto> ResetAsync(CancellationToken ct);
}

public interface IQuizService
{
    Task<IReadOnlyList<GateDto>> GetGatesAsync(CancellationToken ct);
    Task<QuizStateDto> StartAsync(StartQuizRequest request, CancellationToken ct);
    Task<QuizStateDto> ResumeAsync(Guid sessionId, CancellationToken ct);
    Task<AnswerResultDto> AnswerAsync(Guid sessionId, AnswerRequest request, CancellationToken ct);
    Task<HintDto> UseHintAsync(Guid sessionId, CancellationToken ct);
    Task<PotionDto> UsePotionAsync(Guid sessionId, CancellationToken ct);
    Task<RetreatDto> RetreatAsync(Guid sessionId, CancellationToken ct);
    Task AbandonAsync(Guid sessionId, CancellationToken ct);
}

public interface IGiftService
{
    Task<GiftsDto> GetAsync(CancellationToken ct);
    Task<RewardDto> ClaimDailyAsync(CancellationToken ct);
    Task<RewardDto> ClaimWeekAsync(int days, CancellationToken ct);
    Task<PlayerDto> BuyChestAsync(string chestId, CancellationToken ct);
    Task<OpenedChestDto> OpenChestAsync(string chestId, CancellationToken ct);
    Task<IReadOnlyList<CardDto>> GetCardsAsync(CancellationToken ct);
    Task<CardChallengeDto> GetChallengeAsync(string? after, CancellationToken ct);
    Task<CardAnswerDto> AnswerChallengeAsync(CardAnswerRequest request, CancellationToken ct);
}

public interface IShopService
{
    Task<IReadOnlyList<ShopItemDto>> GetItemsAsync(CancellationToken ct);
    Task<PlayerDto> BuyAsync(string itemId, CancellationToken ct);
    Task<PlayerDto> UseElixirAsync(CancellationToken ct);
}

public interface ICourseService
{
    Task<CoursesDto> GetCoursesAsync(CancellationToken ct);
    Task<LessonDto> GetLessonAsync(string unitId, CancellationToken ct);
    Task<TrainingDto> StartAsync(string unitId, CancellationToken ct);
    TrainingDto Resume(Guid sessionId);
    TrainingFeedbackDto Answer(Guid sessionId, TrainingAnswerRequest request);
    Task<TrainingResultDto> FinishAsync(Guid sessionId, CancellationToken ct);
}

public interface ICodexService
{
    Task<IReadOnlyList<VerbDto>> GetVerbsAsync(CancellationToken ct);
    VerbTableDto GetTable(string verbId);
    Task<IReadOnlyList<TenseDto>> GetTensesAsync(CancellationToken ct);
}
