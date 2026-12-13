using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Sajed.Api.Domain;
using Sajed.Api.Services;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/auth")]
[EnableRateLimiting("auth")]
public sealed class AuthController(
    UserManager<ApplicationUser> users,
    SignInManager<ApplicationUser> signIn,
    IEmailSender email,
    IAntiforgery antiforgery) : ControllerBase
{
    [HttpGet("csrf")]
    [AllowAnonymous]
    public IActionResult Csrf() => Ok(new { token = antiforgery.GetAndStoreTokens(HttpContext).RequestToken });

    [HttpPost("register")]
    [AllowAnonymous]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken cancellationToken)
    {
        var user = new ApplicationUser { UserName = request.Email.Trim(), Email = request.Email.Trim(), EmailConfirmed = false };
        IdentityResult result;
        try { result = await users.CreateAsync(user, request.Password); }
        catch (DbUpdateException) { return Conflict(new { message = "Für diese E-Mail-Adresse besteht bereits ein Konto." }); }
        if (!result.Succeeded) return BadRequest(new { errors = result.Errors.Select(x => x.Code) });
        await users.AddToRoleAsync(user, AuthRoles.Customer);
        var token = await users.GenerateEmailConfirmationTokenAsync(user);
        await email.SendAsync(user.Email!, "SAJED E-Mail bestätigen", $"Bestätigungs-Token: {token}", cancellationToken);
        return Accepted(new { message = "Registrierung erfolgreich. Bitte bestätige deine E-Mail-Adresse." });
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is null) return Unauthorized(new { message = "E-Mail-Adresse oder Passwort ist ungültig." });
        var result = await signIn.PasswordSignInAsync(user, request.Password, request.RememberMe, lockoutOnFailure: true);
        if (!result.Succeeded) return Unauthorized(new { message = "E-Mail-Adresse oder Passwort ist ungültig." });
        return Ok(new { email = user.Email, customerId = user.Id, roles = await users.GetRolesAsync(user) });
    }

    [HttpPost("logout")]
    [Authorize]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Logout() { await signIn.SignOutAsync(); return NoContent(); }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me()
    {
        var user = await users.GetUserAsync(User);
        return user is null ? Unauthorized() : Ok(new { customerId = user.Id, email = user.Email, roles = await users.GetRolesAsync(user) });
    }

    [HttpPost("confirm-email")]
    [AllowAnonymous]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ConfirmEmail(ConfirmEmailRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is null) return BadRequest(new { message = "Bestätigung konnte nicht verarbeitet werden." });
        var result = await users.ConfirmEmailAsync(user, request.Token);
        return result.Succeeded ? Ok(new { message = "E-Mail-Adresse bestätigt." }) : BadRequest(new { message = "Bestätigung konnte nicht verarbeitet werden." });
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is not null && await users.IsEmailConfirmedAsync(user))
        {
            var token = await users.GeneratePasswordResetTokenAsync(user);
            await email.SendAsync(user.Email!, "SAJED Passwort zurücksetzen", $"Reset-Token: {token}", cancellationToken);
        }
        return Accepted(new { message = "Wenn die Adresse registriert ist, wurden weitere Hinweise versendet." });
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is null) return BadRequest(new { message = "Passwort konnte nicht zurückgesetzt werden." });
        var result = await users.ResetPasswordAsync(user, request.Token, request.Password);
        return result.Succeeded ? Ok(new { message = "Passwort wurde geändert." }) : BadRequest(new { errors = result.Errors.Select(x => x.Code) });
    }
}

public sealed record RegisterRequest([Required, EmailAddress] string Email, [Required, MinLength(12)] string Password);
public sealed record LoginRequest([Required, EmailAddress] string Email, [Required] string Password, bool RememberMe = false);
public sealed record ConfirmEmailRequest([Required, EmailAddress] string Email, [Required] string Token);
public sealed record ForgotPasswordRequest([Required, EmailAddress] string Email);
public sealed record ResetPasswordRequest([Required, EmailAddress] string Email, [Required] string Token, [Required, MinLength(12)] string Password);
