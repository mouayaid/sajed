using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Sajed.Api.Data;
using Sajed.Api.Domain;

namespace Sajed.Api.Services;

public sealed class ShoppingCartService(CatalogueDbContext db)
{
    public const long MaxSafeInteger = 9_007_199_254_740_991;

    public async Task<CartDto> GetAsync(string customerId, CancellationToken ct) =>
        (await GetSnapshotAsync(customerId, ct)).Cart;

    internal async Task<(CartDto Cart, Dictionary<string, ProductVariant> Variants)> GetSnapshotAsync(string customerId, CancellationToken ct)
    {
        var items = await db.ShoppingCartItems.AsNoTracking().Where(item => item.CustomerId == customerId).ToListAsync(ct);
        var variants = await LoadVariantsAsync(items.Select(item => item.VariantId), ct);
        return (Snapshot(customerId, items, variants), variants);
    }

    public Task<CartDto> ChangeAsync(string customerId, string variantId, int quantity, int? expectedQuantity, CancellationToken ct) =>
        MutateAsync(customerId, [variantId], (items, variants, now) =>
        {
            items.TryGetValue(variantId, out var item);
            if (expectedQuantity is not null && item is null)
                throw new CartException(404, "item_not_found", "Dieser Artikel ist nicht im Warenkorb.");
            if (expectedQuantity is not null && item!.Quantity != expectedQuantity)
                throw new CartException(409, "quantity_changed", "Die Menge hat sich geändert. Bitte versuchen Sie es erneut.");
            if (!variants.TryGetValue(variantId, out var variant))
                throw new CartException(404, "variant_not_found", "Diese Variante ist nicht verfügbar.");
            if (AvailableStock(variant) == 0)
                throw new CartException(409, "variant_unavailable", "Dieser Artikel ist momentan nicht verfügbar.");

            var target = expectedQuantity is null ? (long)(item?.Quantity ?? 0) + quantity : quantity;
            if (target > QuantityLimit(items.Values, variants, variant))
                throw new CartException(409, "quantity_unavailable", "Die gewünschte Menge ist nicht verfügbar.");

            SetQuantity(customerId, items, variantId, (int)target, now);
            return Task.FromResult<IReadOnlyList<CartAdjustment>>([]);
        }, ct);

    public Task<CartDto> RemoveAsync(string customerId, string? variantId, CancellationToken ct) =>
        MutateAsync(customerId, [], (items, _, _) =>
        {
            if (variantId is null)
            {
                db.ShoppingCartItems.RemoveRange(items.Values);
                items.Clear();
            }
            else if (items.Remove(variantId, out var item))
            {
                db.ShoppingCartItems.Remove(item);
            }
            return Task.FromResult<IReadOnlyList<CartAdjustment>>([]);
        }, ct);

    public Task<CartDto> MergeAsync(string customerId, Guid mergeId, IReadOnlyList<GuestCartItem> input, CancellationToken ct)
    {
        var guestItems = input.GroupBy(item => item.VariantId, StringComparer.Ordinal)
            .OrderBy(group => group.Key, StringComparer.Ordinal)
            .Select(group => new GuestCartItem(group.Key, Math.Min(MaxSafeInteger, group.Sum(item => item.Quantity))))
            .ToArray();
        var hash = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(guestItems)));

        return MutateAsync(customerId, guestItems.Select(item => item.VariantId), async (items, variants, now) =>
        {
            var receipt = await db.ShoppingCartMerges.FindAsync([customerId, mergeId], ct);
            if (receipt is not null)
            {
                if (receipt.RequestHash != hash)
                    throw new CartException(409, "merge_id_conflict", "Dieser Zusammenführungsschlüssel wurde bereits verwendet.");
                return JsonSerializer.Deserialize<CartAdjustment[]>(receipt.AdjustmentsJson)!;
            }

            var adjustments = new List<CartAdjustment>();
            foreach (var guestItem in guestItems)
            {
                var variantId = guestItem.VariantId;
                if (!variants.TryGetValue(variantId, out var variant) || AvailableStock(variant) == 0)
                {
                    adjustments.Add(new(variantId, guestItem.Quantity, 0, "unavailable"));
                    continue;
                }

                var current = items.GetValueOrDefault(variantId)?.Quantity ?? 0;
                var maximum = QuantityLimit(items.Values, variants, variant);
                var added = (int)Math.Min(guestItem.Quantity, Math.Max(0, maximum - current));
                if (added > 0) SetQuantity(customerId, items, variantId, current + added, now);
                if (added < guestItem.Quantity) adjustments.Add(new(variantId, guestItem.Quantity, added, "limited"));
            }

            db.ShoppingCartMerges.Add(new ShoppingCartMerge
            {
                CustomerId = customerId, MergeId = mergeId, RequestHash = hash,
                AdjustmentsJson = JsonSerializer.Serialize(adjustments), CreatedAt = now,
            });
            return adjustments;
        }, ct);
    }

    private async Task<CartDto> MutateAsync(string customerId, IEnumerable<string> requestedVariants,
        Func<Dictionary<string, ShoppingCartItem>, Dictionary<string, ProductVariant>, DateTimeOffset, Task<IReadOnlyList<CartAdjustment>>> change,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var createdAt = DateTimeOffset.UtcNow;
        // The unique owner key handles simultaneous first writes. The row lock serializes all writes for that owner.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "ShoppingCarts" ("CustomerId", "CreatedAt", "UpdatedAt") VALUES ({customerId}, {createdAt}, {createdAt})
            ON CONFLICT ("CustomerId") DO NOTHING
            """, ct);
        var locked = await db.ShoppingCarts.FromSqlInterpolated($"""
            SELECT * FROM "ShoppingCarts" WHERE "CustomerId" = {customerId} FOR UPDATE
            """).ToListAsync(ct);
        var items = await db.ShoppingCartItems.Where(item => item.CustomerId == customerId)
            .ToDictionaryAsync(item => item.VariantId, StringComparer.Ordinal, ct);
        var variants = await LoadVariantsAsync(items.Keys.Concat(requestedVariants), ct);
        var adjustments = await change(items, variants, DateTimeOffset.UtcNow);
        if (db.ChangeTracker.HasChanges())
        {
            locked.Single().UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
        return Snapshot(customerId, items.Values, variants) with { Adjustments = adjustments };
    }

    private Task<Dictionary<string, ProductVariant>> LoadVariantsAsync(IEnumerable<string> variantIds, CancellationToken ct)
    {
        var ids = variantIds.Distinct(StringComparer.Ordinal).ToArray();
        return db.ProductVariants.AsNoTracking().Where(variant => ids.Contains(variant.Id))
            .Include(variant => variant.Product).ThenInclude(product => product.Images)
            .Include(variant => variant.Image)
            .Include(variant => variant.VariantOptions).ThenInclude(option => option.OptionValue).ThenInclude(value => value.ProductOption)
            .AsSingleQuery().ToDictionaryAsync(variant => variant.Id, StringComparer.Ordinal, ct);
    }

    private void SetQuantity(string customerId, Dictionary<string, ShoppingCartItem> items, string variantId, int quantity, DateTimeOffset now)
    {
        if (items.TryGetValue(variantId, out var item))
        {
            if (item.Quantity != quantity)
            {
                item.Quantity = quantity;
                item.UpdatedAt = now;
            }
            return;
        }
        item = new ShoppingCartItem { CustomerId = customerId, VariantId = variantId, Quantity = quantity, CreatedAt = now, UpdatedAt = now };
        items.Add(variantId, item);
        db.ShoppingCartItems.Add(item);
    }

    private static int AvailableStock(ProductVariant variant) => variant.IsActive && variant.Product.Status == "published" ? variant.StockQuantity : 0;

    private static long? OrderableSubtotal(ShoppingCartItem item, ProductVariant variant) =>
        item.Quantity <= AvailableStock(variant) && variant.PriceCents <= MaxSafeInteger / item.Quantity
            ? variant.PriceCents * item.Quantity : null;

    private static int QuantityLimit(IEnumerable<ShoppingCartItem> items, Dictionary<string, ProductVariant> variants, ProductVariant variant)
    {
        if (variant.PriceCents == 0) return AvailableStock(variant);
        var budget = MaxSafeInteger;
        foreach (var item in items)
        {
            if (item.VariantId == variant.Id || !variants.TryGetValue(item.VariantId, out var other)) continue;
            budget -= OrderableSubtotal(item, other) ?? 0;
            if (budget <= 0) return 0;
        }
        return (int)Math.Min(AvailableStock(variant), budget / variant.PriceCents);
    }

    private static CartDto Snapshot(string customerId, IEnumerable<ShoppingCartItem> items, Dictionary<string, ProductVariant> variants)
    {
        long quantity = 0;
        long subtotal = 0;
        var lines = new List<CartLine>();
        foreach (var item in items.OrderBy(item => item.CreatedAt).ThenBy(item => item.VariantId, StringComparer.Ordinal))
        {
            quantity += item.Quantity;
            if (!variants.TryGetValue(item.VariantId, out var variant))
            {
                lines.Add(new(item.VariantId, item.Quantity, null, "Artikel nicht verfügbar", null, [], null, null, 0, "unavailable"));
                continue;
            }
            var stock = AvailableStock(variant);
            var published = variant.Product.Status == "published";
            var image = variant.Image ?? variant.Product.Images.OrderByDescending(image => image.IsPrimary).ThenBy(image => image.DisplayOrder).FirstOrDefault();
            var options = variant.VariantOptions.OrderBy(option => option.OptionValue.ProductOption.DisplayOrder)
                .Select(option => new CartOption(option.OptionValue.ProductOption.Name, option.OptionValue.Label)).ToArray();
            var cost = OrderableSubtotal(item, variant);
            if (cost > MaxSafeInteger - subtotal) cost = null;
            var availability = !published || !variant.IsActive ? "unavailable" : stock == 0 ? "out-of-stock" :
                item.Quantity > stock ? "quantity-reduced" : cost is null ? "price-limit" : "available";
            subtotal += cost ?? 0;
            lines.Add(new(item.VariantId, item.Quantity, published ? variant.Product.Slug : null, variant.Product.Name,
                image is null ? null : new CartImage(image.Id, image.Src, image.Alt, image.DisplayOrder, image.IsPrimary), options,
                variant.PriceCents <= MaxSafeInteger ? variant.PriceCents : null, cost, stock, availability));
        }
        return new(customerId, lines, quantity, subtotal, []);
    }
}

public sealed record CartDto(string CustomerId, IReadOnlyList<CartLine> Items, long Quantity, long SubtotalCents,
    IReadOnlyList<CartAdjustment> Adjustments, string? CsrfToken = null);
public sealed record CartLine(string VariantId, int Quantity, string? Slug, string Name, CartImage? Image,
    IReadOnlyList<CartOption> Options, long? PriceCents, long? SubtotalCents, int Stock, string Availability);
public sealed record CartImage(string Id, string Src, string Alt, int DisplayOrder, bool IsPrimary);
public sealed record CartOption(string Name, string Value);
public sealed record CartAdjustment(string VariantId, long RequestedQuantity, int AddedQuantity, string Reason);
public sealed record GuestCartItem(string VariantId, long Quantity);

public sealed class CartException(int statusCode, string code, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string Code { get; } = code;
}
