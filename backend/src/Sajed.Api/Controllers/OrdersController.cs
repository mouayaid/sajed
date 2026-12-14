using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sajed.Api.Domain;
using Sajed.Api.Services;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/orders")]
[Authorize(Roles = AuthRoles.Customer)]
[AutoValidateAntiforgeryToken]
public sealed class OrdersController(OrderService orders) : ControllerBase
{
    [HttpPost]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> Create([FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CreateOrderRequest request, CancellationToken ct)
    {
        var customerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(customerId)) return Unauthorized();
        if (!Guid.TryParseExact(idempotencyKey, "D", out var key) || key == Guid.Empty)
            return BadRequest(new { code = "invalid_idempotency_key", message = "Der Schlüssel für diese Anfrage ist ungültig." });
        if (request.CartVersion is not { Length: 64 } version || !version.All(Uri.IsHexDigit))
            return BadRequest(new { code = "invalid_cart_version", message = "Bitte prüfen Sie Ihre Angaben und den Warenkorb erneut." });
        var details = new CheckoutRequest(request.Email, request.Delivery, request.Billing);
        var errors = CheckoutValidation.Validate(details);
        if (errors.Count > 0) return BadRequest(new { code = "invalid_details", errors });

        try
        {
            var (summary, created) = await orders.CreateAsync(customerId, key, details, version, ct);
            return created ? CreatedAtAction(nameof(Get), new { orderNumber = summary.OrderNumber }, summary) : Ok(summary);
        }
        catch (OrderConflict error)
        {
            return Conflict(new { code = error.Code, message = error.Message, issues = error.Issues });
        }
    }

    [HttpGet("{orderNumber}")]
    public async Task<IActionResult> Get(string orderNumber, [FromHeader(Name = "X-Expected-Customer")] string? expectedCustomer,
        CancellationToken ct)
    {
        var customerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(customerId)) return Unauthorized();
        if (orderNumber.Length != 26 || (expectedCustomer is not null && expectedCustomer != customerId)) return NotFound();
        var order = await orders.GetAsync(customerId, orderNumber, ct);
        return order is null ? NotFound() : Ok(order);
    }
}

public sealed record CreateOrderRequest(string? Email, CheckoutAddress? Delivery, CheckoutAddress? Billing, string? CartVersion);
