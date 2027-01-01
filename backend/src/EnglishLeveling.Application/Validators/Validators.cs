using EnglishLeveling.Application.Dtos.Auth;
using EnglishLeveling.Application.Dtos.Courses;
using EnglishLeveling.Application.Dtos.Gifts;
using EnglishLeveling.Application.Dtos.Players;
using EnglishLeveling.Application.Dtos.Quizzes;
using EnglishLeveling.Application.Dtos.Shop;
using EnglishLeveling.Application.Quizzes;
using EnglishLeveling.Domain.Entities;
using FluentValidation;

namespace EnglishLeveling.Application.Validators;

public sealed class AwakenRequestValidator : AbstractValidator<AwakenRequest>
{
    public AwakenRequestValidator() => RuleFor(r => r.Name).NotEmpty().MaximumLength(20);
}

public sealed class SpendStatRequestValidator : AbstractValidator<SpendStatRequest>
{
    public SpendStatRequestValidator()
    {
        RuleFor(r => r.Stat).Must(s => StatNames.All.Contains(s)).WithMessage("Statistique inconnue.");
        RuleFor(r => r.Count).InclusiveBetween(1, 100);
    }
}

public sealed class EquipTitleRequestValidator : AbstractValidator<EquipTitleRequest>
{
    public EquipTitleRequestValidator() => RuleFor(r => r.Title).NotNull().MaximumLength(60);
}

public sealed class StartQuizRequestValidator : AbstractValidator<StartQuizRequest>
{
    public StartQuizRequestValidator()
    {
        RuleFor(r => r.Mode).Must(m => QuizModes.All.Contains(m)).WithMessage("Mode inconnu.");
        RuleFor(r => r.Rank).NotEmpty();
        RuleFor(r => r.TenseId).NotEmpty().When(r => r.Mode == QuizModes.Drill).WithMessage("Choisis un temps.");
    }
}

public sealed class AnswerRequestValidator : AbstractValidator<AnswerRequest>
{
    public AnswerRequestValidator()
    {
        RuleFor(r => r.Index).GreaterThanOrEqualTo(0);
        RuleFor(r => r.Answers).NotNull().Must(a => a is null || a.Count <= 4).WithMessage("Quatre réponses au maximum.");
        RuleForEach(r => r.Answers).NotNull().MaximumLength(120);
    }
}

public sealed class StartTrainingRequestValidator : AbstractValidator<StartTrainingRequest>
{
    public StartTrainingRequestValidator() => RuleFor(r => r.UnitId).NotEmpty().MaximumLength(60);
}

public sealed class TrainingAnswerRequestValidator : AbstractValidator<TrainingAnswerRequest>
{
    public TrainingAnswerRequestValidator()
    {
        RuleFor(r => r.Index).GreaterThanOrEqualTo(0);
        RuleFor(r => r.Choice).GreaterThanOrEqualTo(0);
    }
}

public sealed class BuyRequestValidator : AbstractValidator<BuyRequest>
{
    public BuyRequestValidator() => RuleFor(r => r.ItemId).NotEmpty();
}

public sealed class CardAnswerRequestValidator : AbstractValidator<CardAnswerRequest>
{
    public CardAnswerRequestValidator()
    {
        RuleFor(r => r.CardId).NotEmpty().MaximumLength(60);
        RuleFor(r => r.Answer).NotNull().MaximumLength(120);
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(r => r.Email).NotEmpty().MaximumLength(200);
        RuleFor(r => r.Password).NotEmpty().MaximumLength(72);
    }
}

public sealed class RefreshRequestValidator : AbstractValidator<RefreshRequest>
{
    public RefreshRequestValidator() => RuleFor(r => r.RefreshToken).NotEmpty().MaximumLength(200);
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(r => r.CurrentPassword).NotEmpty().MaximumLength(72);
        // BCrypt ignore ce qui dépasse 72 octets.
        RuleFor(r => r.NewPassword).NotNull().MinimumLength(8).MaximumLength(72);
    }
}
