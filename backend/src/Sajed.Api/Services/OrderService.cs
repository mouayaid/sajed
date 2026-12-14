using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Sajed.Api.Data;
using Sajed.Api.Domain;

namespace Sajed.Api.Services;

public sealed class OrderService(CatalogueDbContext db, ShoppingCartService carts)
{
    internal async Task<(OrderSummary Summary, bool Created)> CreateAsync(string customerId, Guid key,
        CheckoutRequest details, string cartVersion, CancellationToken ct)
    {
        var delivery = SnapshotAddress(details.Delivery!);
        var billing = details.Billing is null ? delivery with { } : SnapshotAddress(details.Billing);
        var contact = details.Email!.Trim();
        var version = cartVersion.ToUpperInvariant();
        var hash = CheckoutCartReview.Hash(new { contact, delivery, billing, version });

        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
                // Cart writers share this row lock. The catalogue is then read in a single SQL statement.
                var locked = await db.ShoppingCarts.FromSqlInterpolated($"""
                    SELECT * FROM "ShoppingCarts" WHERE "CustomerId" = {customerId} FOR UPDATE
                    """).AsNoTracking().ToListAsync(ct);
                // Read after taking the lock so waiting duplicates can see the first committed order.
                var prior = await FindByKeyAsync(customerId, key, ct);
                if (prior is not null) return Replay(prior, hash);
                if (locked.Count == 0)
                    throw new OrderConflict("cart_invalid", "Ihr Warenkorb ist leer.", [new("empty_cart", null)]);

                var (cart, variants) = await carts.GetSnapshotAsync(customerId, ct);
                var issues = CheckoutCartReview.Issues(cart);
                if (issues.Length > 0)
                    throw new OrderConflict("cart_invalid", "Bitte prüfen Sie die Verfügbarkeit im Warenkorb.", issues);
                if (CheckoutCartReview.Version(cart) != version)
                    throw new OrderConflict("checkout_changed", "Der Warenkorb oder die Preise haben sich geändert. Bitte prüfen Sie Ihre Angaben erneut.");

                var createdAt = DateTimeOffset.UtcNow;
                var order = new Order
                {
                    Id = Guid.NewGuid(),
                    OrderNumber = $"SAJED-{Convert.ToHexString(RandomNumberGenerator.GetBytes(10))}",
                    CustomerId = customerId, IdempotencyKey = key, RequestHash = hash,
                    ContactEmail = contact, Status = OrderStatus.PendingPayment, SubtotalCents = cart.SubtotalCents,
                    // PostgreSQL persists timestamps at microsecond precision.
                    CreatedAt = createdAt.AddTicks(-(createdAt.Ticks % 10)), Delivery = delivery, Billing = billing,
                    Items = cart.Items.Select((line, index) => new OrderItem
                    {
                        Position = index + 1, VariantId = line.VariantId, ProductName = line.Name,
                        VariantDescription = string.Join(" · ", line.Options.Select(option => $"{option.Name}: {option.Value}")),
                        Sku = variants[line.VariantId].Sku, UnitPriceCents = line.PriceCents!.Value,
                        Quantity = line.Quantity, SubtotalCents = line.SubtotalCents!.Value,
                    }).ToList(),
                };
                db.Orders.Add(order);
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return (Summarize(order), true);
            }
            catch (DbUpdateException error) when (error.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: OrderMapping.IdempotencyIndex })
            {
                // The failed transaction has been disposed. Read the winning order in a fresh snapshot.
                db.ChangeTracker.Clear();
                var prior = await FindByKeyAsync(customerId, key, ct);
                if (prior is null) throw;
                return Replay(prior, hash);
            }
            catch (Exception error) when ((error as PostgresException ?? error.InnerException as PostgresException)
                is { SqlState: PostgresErrorCodes.SerializationFailure or PostgresErrorCodes.DeadlockDetected })
            {
                db.ChangeTracker.Clear();
                if (attempt == 3)
                    throw new OrderConflict("checkout_changed", "Der Warenkorb wird gerade aktualisiert. Bitte versuchen Sie es erneut.");
            }
        }
    }

    internal async Task<OrderSummary?> GetAsync(string customerId, string orderNumber, CancellationToken ct)
    {
        var order = await db.Orders.AsNoTracking().Include(order => order.Items)
            .SingleOrDefaultAsync(order => order.CustomerId == customerId && order.OrderNumber == orderNumber, ct);
        return order is null ? null : Summarize(order);
    }

    private Task<Order?> FindByKeyAsync(string customerId, Guid key, CancellationToken ct) =>
        db.Orders.AsNoTracking().Include(order => order.Items)
            .SingleOrDefaultAsync(order => order.CustomerId == customerId && order.IdempotencyKey == key, ct);

    private static (OrderSummary, bool) Replay(Order order, string hash)
    {
        if (order.RequestHash != hash)
            throw new OrderConflict("idempotency_conflict", "Dieser Schlüssel wurde bereits für eine andere Bestellvorbereitung verwendet.");
        return (Summarize(order), false);
    }

    private static OrderAddress SnapshotAddress(CheckoutAddress address) =>
        new(address.FirstName!.Trim(), address.LastName!.Trim(), address.Street!.Trim(), address.HouseNumber!.Trim(),
            string.IsNullOrWhiteSpace(address.AddressLine2) ? null : address.AddressLine2.Trim(),
            address.PostalCode!.Trim(), address.City!.Trim(), address.Country!.Trim());

    private static OrderSummary Summarize(Order order) =>
        new(order.OrderNumber, "pending_payment", order.Currency, order.ContactEmail, order.SubtotalCents, order.CreatedAt,
            order.Delivery, order.Billing, order.Items.OrderBy(item => item.Position).Select(item =>
                new OrderLineSummary(item.Position, item.ProductName, item.VariantDescription, item.Sku, item.UnitPriceCents,
                    item.Quantity, item.SubtotalCents)).ToArray());
}

public sealed record OrderSummary(string OrderNumber, string Status, string Currency, string ContactEmail,
    long SubtotalCents, DateTimeOffset CreatedAt, OrderAddress Delivery, OrderAddress Billing,
    IReadOnlyList<OrderLineSummary> Items);

public sealed record OrderLineSummary(int Position, string ProductName, string VariantDescription, string Sku,
    long UnitPriceCents, int Quantity, long SubtotalCents);

internal sealed class OrderConflict(string code, string message, CheckoutIssue[]? issues = null) : Exception(message)
{
    public string Code { get; } = code;
    public CheckoutIssue[]? Issues { get; } = issues;
}
