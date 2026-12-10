namespace Sajed.Api.Domain;

public sealed class ShoppingCart
{
    public required string CustomerId { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class ShoppingCartItem
{
    public required string CustomerId { get; init; }
    public required string VariantId { get; init; }
    public int Quantity { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class ShoppingCartMerge
{
    public required string CustomerId { get; init; }
    public Guid MergeId { get; init; }
    public required string RequestHash { get; init; }
    public required string AdjustmentsJson { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}
