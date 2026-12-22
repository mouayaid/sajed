namespace Sajed.Api.Domain;

public enum OrderStatus
{
    PendingPayment,
    Expired,
    Cancelled
}

public sealed class Order
{
    public Guid Id { get; init; }
    public required string OrderNumber { get; init; }
    public required string CustomerId { get; init; }
    public Guid IdempotencyKey { get; init; }
    public required string RequestHash { get; init; }
    public required string ContactEmail { get; init; }
    public OrderStatus Status { get; set; }
    public string Currency { get; init; } = "EUR";
    public long SubtotalCents { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? ReservationExpiresAt { get; init; }
    public DateTimeOffset? ClosedAt { get; set; }
    public required OrderAddress Delivery { get; init; }
    public required OrderAddress Billing { get; init; }
    public List<OrderItem> Items { get; init; } = [];
    public List<InventoryReservation> Reservations { get; init; } = [];
}

// All lines share the order's reservation lifecycle and timestamps.
public sealed class InventoryReservation
{
    public Guid Id { get; init; }
    public Guid OrderId { get; init; }
    public int Position { get; init; }
    public string? VariantId { get; set; }
    public int Quantity { get; init; }
}

public sealed record OrderAddress(string FirstName, string LastName, string Street, string HouseNumber,
    string? AddressLine2, string PostalCode, string City, string Country);

public sealed class OrderItem
{
    public Guid OrderId { get; init; }
    public int Position { get; init; }
    public string? VariantId { get; init; }
    public required string ProductName { get; init; }
    public required string VariantDescription { get; init; }
    public required string Sku { get; init; }
    public long UnitPriceCents { get; init; }
    public int Quantity { get; init; }
    public long SubtotalCents { get; init; }
}
