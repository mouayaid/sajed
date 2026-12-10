using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sajed.Api.Domain;
using Sajed.Api.Services;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/cart")]
[Authorize(Roles = AuthRoles.Customer)]
[AutoValidateAntiforgeryToken]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class CartController(ShoppingCartService carts, IAntiforgery antiforgery) : ControllerBase
{
    [HttpGet]
    public Task<IActionResult> Get(CancellationToken ct) => ForCustomer(async customerId =>
    {
        var cart = await carts.GetAsync(customerId, ct);
        return cart with { CsrfToken = antiforgery.GetAndStoreTokens(HttpContext).RequestToken };
    });

    [HttpPost("items")]
    public Task<IActionResult> Add(AddCartItemRequest request, CancellationToken ct) =>
        ValidVariant(request.VariantId) && request.Quantity > 0
            ? ForCustomer(customer => carts.ChangeAsync(customer, request.VariantId, request.Quantity, null, ct))
            : InvalidItem();

    [HttpPatch("items/{variantId}")]
    public Task<IActionResult> Update(string variantId, UpdateCartItemRequest request, CancellationToken ct) =>
        ValidVariant(variantId) && request.Quantity > 0 && request.ExpectedQuantity > 0
            ? ForCustomer(customer => carts.ChangeAsync(customer, variantId, request.Quantity, request.ExpectedQuantity, ct))
            : InvalidItem();

    [HttpDelete("items/{variantId}")]
    public Task<IActionResult> Remove(string variantId, CancellationToken ct) => ValidVariant(variantId)
        ? ForCustomer(customer => carts.RemoveAsync(customer, variantId, ct)) : InvalidItem();

    [HttpDelete]
    public Task<IActionResult> Clear(CancellationToken ct) => ForCustomer(customer => carts.RemoveAsync(customer, null, ct));

    [HttpPost("merge")]
    [RequestSizeLimit(131_072)]
    public Task<IActionResult> Merge(MergeCartRequest request, CancellationToken ct) =>
        request.MergeId != Guid.Empty && request.Items is { Length: > 0 and <= 1024 }
        && request.Items.All(item => item is not null && ValidVariant(item.VariantId) && item.Quantity is > 0 and <= ShoppingCartService.MaxSafeInteger)
            ? ForCustomer(customer => carts.MergeAsync(customer, request.MergeId, request.Items, ct))
            : Task.FromResult<IActionResult>(Problem(statusCode: 400, detail: "Ungültige Daten für die Zusammenführung.",
                extensions: new Dictionary<string, object?> { ["code"] = "invalid_merge" }));

    private async Task<IActionResult> ForCustomer(Func<string, Task<CartDto>> action)
    {
        var customerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(customerId)) return Unauthorized();
        try { return Ok(await action(customerId)); }
        catch (CartException error)
        {
            return Problem(statusCode: error.StatusCode, detail: error.Message,
                extensions: new Dictionary<string, object?> { ["code"] = error.Code });
        }
    }

    private static bool ValidVariant(string? variantId) => variantId is { Length: > 0 and <= 128 }
        && variantId is not ("." or "..") && !string.IsNullOrWhiteSpace(variantId)
        && !variantId.Any(character => char.IsControl(character) || character is '/' or '\\');

    private Task<IActionResult> InvalidItem() => Task.FromResult<IActionResult>(Problem(statusCode: 400,
        detail: "Bitte geben Sie eine gültige Variante und eine positive ganze Menge an.",
        extensions: new Dictionary<string, object?> { ["code"] = "invalid_item" }));
}

public sealed record AddCartItemRequest(string VariantId, int Quantity);
public sealed record UpdateCartItemRequest(int Quantity, int ExpectedQuantity);
public sealed record MergeCartRequest(Guid MergeId, GuestCartItem[] Items);
