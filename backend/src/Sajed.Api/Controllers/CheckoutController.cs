using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sajed.Api.Domain;
using Sajed.Api.Services;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/checkout")]
[Authorize(Roles = AuthRoles.Customer)]
[AutoValidateAntiforgeryToken]
public sealed class CheckoutController(ShoppingCartService carts) : ControllerBase
{
    [HttpGet]
    public Task<IActionResult> Get(CancellationToken ct) => CheckCart(ct);

    [HttpPost("validate")]
    [RequestSizeLimit(8192)]
    public Task<IActionResult> Validate(CheckoutRequest request, CancellationToken ct)
    {
        var errors = CheckoutValidation.Validate(request);
        return errors.Count == 0 ? CheckCart(ct, validating: true) : Task.FromResult<IActionResult>(
            BadRequest(new { code = "invalid_details", errors }));
    }

    private async Task<IActionResult> CheckCart(CancellationToken ct, bool validating = false)
    {
        var customerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(customerId)) return Unauthorized();

        var cart = await carts.GetAsync(customerId, ct);
        var issues = cart.Items.Count == 0
            ? [new CheckoutIssue("empty_cart", null)]
            : cart.Items.Where(item => item.Availability != "available")
                .Select(item => new CheckoutIssue(item.Availability, item.VariantId)).ToArray();
        var snapshot = new CheckoutSnapshot(User.FindFirstValue(ClaimTypes.Email), cart, issues);
        return validating && issues.Length > 0 ? Conflict(snapshot) : Ok(snapshot);
    }
}

public sealed record CheckoutIssue(string Code, string? VariantId);
public sealed record CheckoutSnapshot(string? Email, CartDto Cart, CheckoutIssue[] Issues);
