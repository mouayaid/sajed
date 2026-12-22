using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Sajed.Api.Domain;

namespace Sajed.Api.Data;

public sealed class CatalogueDbContext(DbContextOptions<CatalogueDbContext> options) : IdentityDbContext<Domain.ApplicationUser>(options)
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductCategory> ProductCategories => Set<ProductCategory>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<ProductAttribute> ProductAttributes => Set<ProductAttribute>();
    public DbSet<ProductOption> ProductOptions => Set<ProductOption>();
    public DbSet<OptionValue> OptionValues => Set<OptionValue>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<VariantOption> VariantOptions => Set<VariantOption>();
    public DbSet<ShoppingCart> ShoppingCarts => Set<ShoppingCart>();
    public DbSet<ShoppingCartItem> ShoppingCartItems => Set<ShoppingCartItem>();
    public DbSet<ShoppingCartMerge> ShoppingCartMerges => Set<ShoppingCartMerge>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<InventoryReservation> InventoryReservations => Set<InventoryReservation>();

    public int AvailableStock(string variantId, int physicalStock, DateTimeOffset now) =>
        throw new NotSupportedException("Inventory availability is calculated in PostgreSQL.");

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);
        OrderMapping.Configure(model);
        model.HasDbFunction(typeof(CatalogueDbContext).GetMethod(nameof(AvailableStock))!)
            .HasName("sajed_available_stock");
        model.Entity<ApplicationUser>()
            .HasIndex(user => user.NormalizedEmail)
            .IsUnique()
            .HasFilter("\"NormalizedEmail\" IS NOT NULL");

        model.Entity<ShoppingCart>(entity =>
        {
            entity.HasKey(cart => cart.CustomerId);
            entity.HasOne<ApplicationUser>().WithOne().HasForeignKey<ShoppingCart>(cart => cart.CustomerId);
        });
        model.Entity<ShoppingCartItem>(entity =>
        {
            entity.HasKey(item => new { item.CustomerId, item.VariantId });
            entity.HasOne<ShoppingCart>().WithMany().HasForeignKey(item => item.CustomerId);
            entity.HasOne<ProductVariant>().WithMany().HasForeignKey(item => item.VariantId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable("ShoppingCartItems", table =>
                table.HasCheckConstraint("CK_ShoppingCartItem_Quantity_Positive", "\"Quantity\" > 0"));
        });
        model.Entity<ShoppingCartMerge>(entity =>
        {
            entity.HasKey(merge => new { merge.CustomerId, merge.MergeId });
            entity.HasOne<ShoppingCart>().WithMany().HasForeignKey(merge => merge.CustomerId);
            entity.Property(merge => merge.RequestHash).HasMaxLength(64);
            entity.Property(merge => merge.AdjustmentsJson).HasColumnType("jsonb");
        });

        model.Entity<Category>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.Slug).IsUnique();
            entity.Property(x => x.Id).HasMaxLength(64);
            entity.Property(x => x.Slug).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Name).HasMaxLength(200).IsRequired();
            entity.HasOne(x => x.ParentCategory).WithMany(x => x.Children)
                .HasForeignKey(x => x.ParentCategoryId).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Product>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.Slug).IsUnique();
            entity.HasIndex(x => new { x.Status, x.CreatedAt });
            entity.Property(x => x.Id).HasMaxLength(64);
            entity.Property(x => x.Slug).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Name).HasMaxLength(240).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
        });

        model.Entity<ProductCategory>().HasKey(x => new { x.ProductId, x.CategoryId });
        model.Entity<ProductCategory>().HasOne(x => x.Product).WithMany(x => x.ProductCategories).HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<ProductCategory>().HasOne(x => x.Category).WithMany(x => x.ProductCategories).HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);

        model.Entity<ProductImage>().HasKey(x => x.Id);
        model.Entity<ProductImage>().HasIndex(x => new { x.ProductId, x.DisplayOrder });
        model.Entity<ProductImage>().HasOne(x => x.Product).WithMany(x => x.Images).HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);

        model.Entity<ProductAttribute>().HasKey(x => x.Id);
        model.Entity<ProductAttribute>().HasIndex(x => x.ProductId);
        model.Entity<ProductAttribute>().HasOne(x => x.Product).WithMany(x => x.Attributes).HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);

        model.Entity<ProductOption>().HasKey(x => new { x.ProductId, x.Id });
        model.Entity<ProductOption>().HasOne(x => x.Product).WithMany(x => x.Options).HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<OptionValue>().HasKey(x => new { x.ProductId, x.ProductOptionId, x.Id });
        model.Entity<OptionValue>().HasOne(x => x.ProductOption).WithMany(x => x.Values)
            .HasForeignKey(x => new { x.ProductId, x.ProductOptionId }).OnDelete(DeleteBehavior.Cascade);

        model.Entity<ProductVariant>().HasKey(x => x.Id);
        model.Entity<ProductVariant>().HasIndex(x => x.Sku).IsUnique();
        model.Entity<ProductVariant>().HasIndex(x => new { x.ProductId, x.IsActive, x.StockQuantity });
        model.Entity<ProductVariant>().Property(x => x.PriceCents).HasColumnType("bigint");
        model.Entity<ProductVariant>().Property(x => x.ComparisonPriceCents).HasColumnType("bigint");
        model.Entity<ProductVariant>().ToTable("ProductVariants", table =>
        {
            table.HasCheckConstraint("CK_ProductVariant_PriceCents_NonNegative", "\"PriceCents\" >= 0");
            table.HasCheckConstraint("CK_ProductVariant_StockQuantity_NonNegative", "\"StockQuantity\" >= 0");
        });
        model.Entity<ProductVariant>().HasOne(x => x.Product).WithMany(x => x.Variants).HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<ProductVariant>().HasOne(x => x.Image).WithMany().HasForeignKey(x => x.ImageId).OnDelete(DeleteBehavior.SetNull);

        model.Entity<VariantOption>().HasKey(x => new { x.VariantId, x.ProductId, x.ProductOptionId, x.OptionValueId });
        model.Entity<VariantOption>().HasIndex(x => new { x.VariantId, x.ProductOptionId }).IsUnique();
        model.Entity<VariantOption>().HasOne(x => x.Variant).WithMany(x => x.VariantOptions).HasForeignKey(x => x.VariantId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<VariantOption>().HasOne(x => x.OptionValue).WithMany(x => x.VariantOptions)
            .HasForeignKey(x => new { x.ProductId, x.ProductOptionId, x.OptionValueId }).OnDelete(DeleteBehavior.Restrict);
        model.Entity<ProductVariant>().HasIndex(x => x.ProductId).IsUnique()
            .HasFilter("\"IsActive\" = TRUE AND \"IsDefault\" = TRUE");
    }
}
