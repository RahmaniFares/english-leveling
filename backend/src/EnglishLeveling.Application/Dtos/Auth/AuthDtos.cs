namespace EnglishLeveling.Application.Dtos.Auth;

public sealed record LoginRequest(string Email, string Password);
public sealed record RegisterRequest(string Email, string Password);
public sealed record RefreshRequest(string RefreshToken);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public sealed record TokensDto(string AccessToken, string RefreshToken);
public sealed record UserDto(Guid Id, string Email);
