using System.Security.Cryptography;
using System.Text.Json;

namespace Sajed.Api.Services;

internal static class CheckoutCartReview
{
    internal static CheckoutIssue[] Issues(CartDto cart) =>
        cart.Items.Count == 0 ? [new("empty_cart", null)] : cart.Items
            .Where(item => item.Availability != "available")
            .Select(item => new CheckoutIssue(item.Availability, item.VariantId)).ToArray();

    internal static string Version(CartDto cart) => Hash(new
    {
        cart.CustomerId,
        cart.SubtotalCents,
        Items = cart.Items.OrderBy(item => item.VariantId, StringComparer.Ordinal).Select(item => new
        {
            item.VariantId, item.Quantity, item.PriceCents, item.Name,
            Options = item.Options.OrderBy(option => option.Name, StringComparer.Ordinal)
                .ThenBy(option => option.Value, StringComparer.Ordinal),
        }),
    });

    internal static string Hash<T>(T data) => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(data)));
}

public sealed record CheckoutIssue(string Code, string? VariantId);
