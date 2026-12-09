using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Sajed.Api.Domain;

namespace Sajed.Api.Data;

public static class CatalogueSeeder
{
    public static async Task SeedAsync(CatalogueDbContext db, CancellationToken cancellationToken = default)
    {
        if (await db.Products.AnyAsync(cancellationToken)) return;

        var path = Path.Combine(AppContext.BaseDirectory, "Data", "catalogue.seed.json");
        await using var stream = File.OpenRead(path);
        var snapshot = await JsonSerializer.DeserializeAsync<SeedSnapshot>(stream,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }, cancellationToken)
            ?? throw new InvalidOperationException("The catalogue seed snapshot is invalid.");

        foreach (var product in snapshot.Products.Where(x => x.Status == "published"))
            if (product.Variants.Count(x => x.IsActive && x.IsDefault) != 1)
                throw new InvalidOperationException($"Published product '{product.Id}' must have exactly one active default variant.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        foreach (var category in snapshot.Categories)
        {
            db.Categories.Add(new Category { Id = category.Id, Name = category.Name, Slug = category.Slug, Description = category.Description, DisplayOrder = category.DisplayOrder, IsActive = category.IsActive });
        }
        await db.SaveChangesAsync(cancellationToken);

        foreach (var product in snapshot.Products)
        {
            var entity = new Product
            {
                Id = product.Id, Name = product.Name, Slug = product.Slug, ShortDescription = product.ShortDescription,
                Description = product.Description, Status = product.Status, IsFeatured = product.IsFeatured,
                CreatedAt = product.CreatedAt.ToUniversalTime(), UpdatedAt = product.UpdatedAt.ToUniversalTime(),
            };
            foreach (var categoryId in product.CategoryIds) entity.ProductCategories.Add(new ProductCategory { ProductId = product.Id, CategoryId = categoryId });
            foreach (var (image, index) in product.Images.Select((image, index) => (image, index)))
                entity.Images.Add(new ProductImage { Id = image.Id, ProductId = product.Id, Src = image.Src, Alt = image.Alt, DisplayOrder = image.DisplayOrder, IsPrimary = image.IsPrimary });
            foreach (var (attribute, index) in product.Attributes.Select((attribute, index) => (attribute, index)))
                entity.Attributes.Add(new ProductAttribute { Id = $"{product.Id}:attribute:{index}", ProductId = product.Id, Name = attribute.Name, Value = attribute.Value });
            foreach (var (option, optionIndex) in product.Options.Select((option, index) => (option, index)))
            {
                var optionEntity = new ProductOption { Id = option.Id, ProductId = product.Id, Name = option.Name, DisplayOrder = optionIndex };
                foreach (var (value, valueIndex) in option.Values.Select((value, index) => (value, index)))
                    optionEntity.Values.Add(new OptionValue { ProductId = product.Id, ProductOptionId = option.Id, Id = value.Id, Label = value.Label, DisplayOrder = valueIndex });
                entity.Options.Add(optionEntity);
            }
            foreach (var variant in product.Variants)
            {
                var variantEntity = new ProductVariant
                {
                    Id = variant.Id, ProductId = product.Id, Sku = variant.Sku, PriceCents = variant.PriceCents,
                    ComparisonPriceCents = variant.ComparisonPriceCents, StockQuantity = variant.StockQuantity,
                    IsActive = variant.IsActive, IsDefault = variant.IsDefault, ImageId = variant.ImageId,
                };
                foreach (var selection in variant.SelectedOptions)
                    variantEntity.VariantOptions.Add(new VariantOption { VariantId = variant.Id, ProductId = product.Id, ProductOptionId = selection.Key, OptionValueId = selection.Value });
                entity.Variants.Add(variantEntity);
            }
            db.Products.Add(entity);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private sealed record SeedSnapshot(IReadOnlyList<SeedCategory> Categories, IReadOnlyList<SeedProduct> Products);
    private sealed record SeedCategory(string Id, string Name, string Slug, string Description, int DisplayOrder, bool IsActive);
    private sealed record SeedProduct(
        string Id, string Name, string Slug, string ShortDescription, string Description, string[] CategoryIds,
        SeedImage[] Images, SeedAttribute[] Attributes, SeedOption[] Options, SeedVariant[] Variants,
        string Status, bool IsFeatured, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
    private sealed record SeedImage(string Id, string Src, string Alt, int DisplayOrder, bool IsPrimary);
    private sealed record SeedAttribute(string Name, string Value);
    private sealed record SeedOption(string Id, string Name, SeedValue[] Values);
    private sealed record SeedValue(string Id, string Label);
    private sealed record SeedVariant(
        string Id, string Sku, long PriceCents, long? ComparisonPriceCents, int StockQuantity,
        Dictionary<string, string> SelectedOptions, bool IsActive, bool IsDefault, string? ImageId);
}
