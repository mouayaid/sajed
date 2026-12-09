namespace Sajed.Api.Domain;

public sealed class Category
{
    public required string Id { get; init; }
    public required string Name { get; set; }
    public required string Slug { get; init; }
    public string Description { get; set; } = "";
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; }
    public string? ParentCategoryId { get; set; }
    public Category? ParentCategory { get; set; }
    public ICollection<Category> Children { get; } = [];
    public ICollection<ProductCategory> ProductCategories { get; } = [];
}

public sealed class Product
{
    public required string Id { get; init; }
    public required string Name { get; set; }
    public required string Slug { get; init; }
    public string ShortDescription { get; set; } = "";
    public string Description { get; set; } = "";
    public required string Status { get; set; }
    public bool IsFeatured { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; set; }
    public ICollection<ProductCategory> ProductCategories { get; } = [];
    public ICollection<ProductImage> Images { get; } = [];
    public ICollection<ProductAttribute> Attributes { get; } = [];
    public ICollection<ProductOption> Options { get; } = [];
    public ICollection<ProductVariant> Variants { get; } = [];
}

public sealed class ProductCategory
{
    public required string ProductId { get; init; }
    public Product Product { get; init; } = null!;
    public required string CategoryId { get; init; }
    public Category Category { get; init; } = null!;
}

public sealed class ProductImage
{
    public required string Id { get; init; }
    public required string ProductId { get; init; }
    public Product Product { get; init; } = null!;
    public required string Src { get; set; }
    public required string Alt { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsPrimary { get; set; }
}

public sealed class ProductAttribute
{
    public required string Id { get; init; }
    public required string ProductId { get; init; }
    public Product Product { get; init; } = null!;
    public required string Name { get; set; }
    public required string Value { get; set; }
}

public sealed class ProductOption
{
    public required string Id { get; init; }
    public required string ProductId { get; init; }
    public Product Product { get; init; } = null!;
    public required string Name { get; set; }
    public int DisplayOrder { get; set; }
    public ICollection<OptionValue> Values { get; } = [];
}

public sealed class OptionValue
{
    public required string ProductId { get; init; }
    public required string ProductOptionId { get; init; }
    public ProductOption ProductOption { get; init; } = null!;
    public required string Id { get; init; }
    public required string Label { get; set; }
    public int DisplayOrder { get; set; }
    public ICollection<VariantOption> VariantOptions { get; } = [];
}

public sealed class ProductVariant
{
    public required string Id { get; init; }
    public required string ProductId { get; init; }
    public Product Product { get; init; } = null!;
    public required string Sku { get; init; }
    public long PriceCents { get; set; }
    public long? ComparisonPriceCents { get; set; }
    public int StockQuantity { get; set; }
    public bool IsActive { get; set; }
    public bool IsDefault { get; set; }
    public string? ImageId { get; set; }
    public ProductImage? Image { get; set; }
    public ICollection<VariantOption> VariantOptions { get; } = [];
}

public sealed class VariantOption
{
    public required string VariantId { get; init; }
    public ProductVariant Variant { get; init; } = null!;
    public required string ProductId { get; init; }
    public required string ProductOptionId { get; init; }
    public required string OptionValueId { get; init; }
    public OptionValue OptionValue { get; init; } = null!;
}
