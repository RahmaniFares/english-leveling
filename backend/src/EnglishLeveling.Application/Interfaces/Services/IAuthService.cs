using EnglishLeveling.Application.Dtos.Auth;

namespace EnglishLeveling.Application.Interfaces.Services;

public interface IAuthService
{
    Task<TokensDto> RegisterAsync(RegisterRequest request, CancellationToken ct);
    Task<TokensDto> LoginAsync(LoginRequest request, CancellationToken ct);
    Task<TokensDto> RefreshAsync(string refreshToken, CancellationToken ct);
    Task LogoutAsync(string refreshToken, CancellationToken ct);
    Task<UserDto> GetMeAsync(CancellationToken ct);
    /// <summary>Déconnecte tous les appareils, puis reconnecte celui qui a fait la demande.</summary>
    Task<TokensDto> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken ct);
}
