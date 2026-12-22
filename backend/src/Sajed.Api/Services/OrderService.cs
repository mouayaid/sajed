using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using Sajed.Api.Data;
using Sajed.Api.Domain;

namespace Sajed.Api.Services;

public sealed class OrderService(CatalogueDbContext db, ShoppingCartService carts, IInventoryClock clock, IOptions<InventoryOptions> settings)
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
                // All cart writers acquire the owner lock first.
                var locked = await db.ShoppingCarts.FromSqlInterpolated($"""
                    SELECT * FROM "ShoppingCarts" WHERE "CustomerId" = {customerId} FOR UPDATE
                    """).AsNoTracking().ToListAsync(ct);
                // Read after taking the lock so waiting duplicates can see the first committed order.
                var prior = await FindByKeyAsync(customerId, key, ct);
                if (prior is not null) return Replay(prior, hash, await clock.UtcNowAsync(ct));
                if (locked.Count == 0)
                    throw new OrderConflict("cart_invalid", "Ihr Warenkorb ist leer.", [new("empty_cart", null)]);

                var previous = (await db.Orders.FromSqlInterpolated($"""
                    SELECT * FROM "Orders" WHERE "CustomerId" = {customerId} AND "Status" = 'PendingPayment'
                        AND "ReservationExpiresAt" IS NOT NULL FOR UPDATE
                    """).ToListAsync(ct)).SingleOrDefault();
                if (previous is not null)
                {
                    if (previous.ReservationExpiresAt > await clock.UtcNowAsync(ct)) throw ActiveOrder(previous.OrderNumber);
                    await CloseAsync(previous, OrderStatus.Expired, previous.ReservationExpiresAt!.Value, ct);
                    // Free the partial unique index entry before inserting its replacement.
                    await db.SaveChangesAsync(ct);
                }

                var items = await carts.ReadItemsAsync(customerId, ct);
                var variantIds = items.Select(item => item.VariantId).ToArray();
                if (variantIds.Length != 0)
                {
                    await db.Database.ExecuteSqlInterpolatedAsync($"""
                        SELECT "Id" FROM "ProductVariants" WHERE "Id" = ANY({variantIds})
                        ORDER BY "Id" COLLATE "C" FOR NO KEY UPDATE
                        """, ct);
                }
                // ReadCommitted starts a new snapshot here, after the variant locks.
                var now = await clock.UtcNowAsync(ct);
                var (cart, variants) = await carts.GetSnapshotAsync(customerId, items, now, ct);
                var issues = CheckoutCartReview.Issues(cart);
                if (issues.Length > 0)
                    throw new OrderConflict("cart_invalid", "Bitte prüfen Sie die Verfügbarkeit im Warenkorb.", issues);
                if (CheckoutCartReview.Version(cart) != version)
                    throw new OrderConflict("checkout_changed", "Der Warenkorb oder die Preise haben sich geändert. Bitte prüfen Sie Ihre Angaben erneut.");

                var order = new Order
                {
                    Id = Guid.NewGuid(),
                    OrderNumber = $"SAJED-{Convert.ToHexString(RandomNumberGenerator.GetBytes(10))}",
                    CustomerId = customerId, IdempotencyKey = key, RequestHash = hash,
                    ContactEmail = contact, Status = OrderStatus.PendingPayment, SubtotalCents = cart.SubtotalCents,
                    CreatedAt = now, ReservationExpiresAt = now.AddMinutes(settings.Value.ReservationMinutes),
                    Delivery = delivery, Billing = billing,
                    Items = cart.Items.Select((line, index) => new OrderItem
                    {
                        Position = index + 1, VariantId = line.VariantId, ProductName = line.Name,
                        VariantDescription = string.Join(" · ", line.Options.Select(option => $"{option.Name}: {option.Value}")),
                        Sku = variants[line.VariantId].ProductVariant.Sku, UnitPriceCents = line.PriceCents!.Value,
                        Quantity = line.Quantity, SubtotalCents = line.SubtotalCents!.Value,
                    }).ToList(),
                    Reservations = cart.Items.Select((line, index) => new InventoryReservation
                    {
                        Id = Guid.NewGuid(), Position = index + 1, VariantId = line.VariantId, Quantity = line.Quantity,
                    }).ToList(),
                };
                db.Orders.Add(order);
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return (Summarize(order, await clock.UtcNowAsync(ct)), true);
            }
            catch (DbUpdateException error) when (error.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: OrderMapping.IdempotencyIndex })
            {
                // The failed transaction has been disposed. Read the winning order in a fresh snapshot.
                db.ChangeTracker.Clear();
                var prior = await FindByKeyAsync(customerId, key, ct);
                if (prior is null) throw;
                return Replay(prior, hash, await clock.UtcNowAsync(ct));
            }
            catch (DbUpdateException error) when (error.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: OrderMapping.ReservedOrderIndex })
            {
                db.ChangeTracker.Clear();
                var number = await db.Orders.Where(order => order.CustomerId == customerId &&
                    order.Status == OrderStatus.PendingPayment && order.ReservationExpiresAt != null)
                    .Select(order => order.OrderNumber).SingleOrDefaultAsync(ct);
                if (number is null) throw;
                throw ActiveOrder(number);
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
        return order is null ? null : Summarize(order, await clock.UtcNowAsync(ct));
    }

    internal async Task<OrderSummary?> RecoverAsync(string customerId, Guid key, CancellationToken ct)
    {
        var order = await FindByKeyAsync(customerId, key, ct);
        return order is null ? null : Summarize(order, await clock.UtcNowAsync(ct));
    }

    internal async Task<OrderSummary?> CancelAsync(string customerId, string orderNumber, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var order = (await db.Orders.FromSqlInterpolated($"""
            SELECT * FROM "Orders" WHERE "CustomerId" = {customerId} AND "OrderNumber" = {orderNumber} FOR UPDATE
            """).ToListAsync(ct)).SingleOrDefault();
        if (order is null) return null;
        var now = await clock.UtcNowAsync(ct);
        if (order.Status == OrderStatus.PendingPayment)
        {
            if (order.ReservationExpiresAt is { } expiry && expiry <= now)
                await CloseAsync(order, OrderStatus.Expired, expiry, ct);
            else
                await CloseAsync(order, OrderStatus.Cancelled, now, ct);
            await db.SaveChangesAsync(ct);
        }
        await db.Entry(order).Collection(current => current.Items).LoadAsync(ct);
        await transaction.CommitAsync(ct);
        return Summarize(order, now);
    }

    internal async Task ExpireBatchAsync(CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var now = await clock.UtcNowAsync(ct);
        var overdue = await db.Orders.FromSqlInterpolated($"""
            SELECT * FROM "Orders" WHERE "Status" = 'PendingPayment' AND "ReservationExpiresAt" <= {now}
            ORDER BY "ReservationExpiresAt", "Id" LIMIT 100 FOR UPDATE SKIP LOCKED
            """).ToListAsync(ct);
        if (overdue.Count == 0) return;
        foreach (var order in overdue)
        {
            order.Status = OrderStatus.Expired;
            order.ClosedAt = order.ReservationExpiresAt;
        }
        await DropVariantReferencesAsync(overdue.Select(order => order.Id).ToArray(), ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    // Availability is clamped at zero, so oversold variants are only visible here.
    internal Task<int> CountOversoldVariantsAsync(CancellationToken ct) => db.Database.SqlQuery<int>($"""
        SELECT count(*)::integer AS "Value" FROM (
            SELECT r."VariantId" FROM "InventoryReservations" r
            JOIN "Orders" o ON o."Id" = r."OrderId"
            JOIN "ProductVariants" v ON v."Id" = r."VariantId"
            WHERE o."Status" = 'PendingPayment' AND o."ReservationExpiresAt" > clock_timestamp()
            GROUP BY r."VariantId", v."StockQuantity"
            HAVING SUM(r."Quantity") > v."StockQuantity") oversold
        """).SingleAsync(ct);

    private async Task CloseAsync(Order order, OrderStatus status, DateTimeOffset at, CancellationToken ct)
    {
        order.Status = status;
        order.ClosedAt = at;
        if (order.ReservationExpiresAt is not null) await DropVariantReferencesAsync([order.Id], ct);
    }

    private Task<int> DropVariantReferencesAsync(Guid[] orders, CancellationToken ct) =>
        db.InventoryReservations.Where(reservation => orders.Contains(reservation.OrderId))
            .ExecuteUpdateAsync(updates => updates.SetProperty(reservation => reservation.VariantId, (string?)null), ct);

    private static OrderConflict ActiveOrder(string number) =>
        new("active_order", "Für Sie sind bereits Artikel reserviert. Sie können die vorhandene Bestellvorbereitung öffnen.", orderNumber: number);

    private Task<Order?> FindByKeyAsync(string customerId, Guid key, CancellationToken ct) =>
        db.Orders.AsNoTracking().Include(order => order.Items)
            .SingleOrDefaultAsync(order => order.CustomerId == customerId && order.IdempotencyKey == key, ct);

    private static (OrderSummary, bool) Replay(Order order, string hash, DateTimeOffset now)
    {
        if (order.RequestHash != hash)
            throw new OrderConflict("idempotency_conflict", "Dieser Schlüssel wurde bereits für eine andere Bestellvorbereitung verwendet.");
        return (Summarize(order, now), false);
    }

    private static OrderAddress SnapshotAddress(CheckoutAddress address) =>
        new(address.FirstName!.Trim(), address.LastName!.Trim(), address.Street!.Trim(), address.HouseNumber!.Trim(),
            string.IsNullOrWhiteSpace(address.AddressLine2) ? null : address.AddressLine2.Trim(),
            address.PostalCode!.Trim(), address.City!.Trim(), address.Country!.Trim());

    private static OrderSummary Summarize(Order order, DateTimeOffset now)
    {
        var status = order.Status == OrderStatus.PendingPayment && order.ReservationExpiresAt <= now
            ? OrderStatus.Expired : order.Status;
        var reservation = order.ReservationExpiresAt is null ? "unreserved" : status switch
        {
            OrderStatus.PendingPayment => "active",
            OrderStatus.Expired => "expired",
            _ => "released",
        };
        return new(order.OrderNumber, status switch
            {
                OrderStatus.PendingPayment => "pending_payment",
                OrderStatus.Expired => "expired",
                _ => "cancelled",
            }, order.Currency, order.ContactEmail, order.SubtotalCents, order.CreatedAt,
            order.Delivery, order.Billing, order.Items.OrderBy(item => item.Position).Select(item =>
                new OrderLineSummary(item.Position, item.ProductName, item.VariantDescription, item.Sku, item.UnitPriceCents,
                    item.Quantity, item.SubtotalCents)).ToArray(),
            new(reservation, reservation == "active", order.ReservationExpiresAt, status == OrderStatus.PendingPayment, now));
    }
}

public sealed record OrderSummary(string OrderNumber, string Status, string Currency, string ContactEmail,
    long SubtotalCents, DateTimeOffset CreatedAt, OrderAddress Delivery, OrderAddress Billing,
    IReadOnlyList<OrderLineSummary> Items, ReservationSummary Reservation);

public sealed record ReservationSummary(string Status, bool IsReserved, DateTimeOffset? ExpiresAt, bool CanCancel, DateTimeOffset ServerTime);

public sealed record OrderLineSummary(int Position, string ProductName, string VariantDescription, string Sku,
    long UnitPriceCents, int Quantity, long SubtotalCents);

internal sealed class OrderConflict(string code, string message, CheckoutIssue[]? issues = null, string? orderNumber = null) : Exception(message)
{
    public string Code { get; } = code;
    public CheckoutIssue[]? Issues { get; } = issues;
    public string? OrderNumber { get; } = orderNumber;
}
