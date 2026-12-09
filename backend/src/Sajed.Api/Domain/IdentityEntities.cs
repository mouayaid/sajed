using Microsoft.AspNetCore.Identity;

namespace Sajed.Api.Domain;

public sealed class ApplicationUser : IdentityUser
{
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public static class AuthRoles
{
    public const string Customer = "Customer";
    public const string Administrator = "Administrator";
}
