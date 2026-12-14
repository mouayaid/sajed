using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Sajed.Api.Domain;

namespace Sajed.Api.Data;

internal static class OrderMapping
{
    internal const string IdempotencyIndex = "IX_Orders_CustomerId_IdempotencyKey";

    internal static void Configure(ModelBuilder model)
    {
        model.Entity<Order>(entity =>
        {
            entity.HasKey(order => order.Id);
            entity.HasIndex(order => order.OrderNumber).IsUnique();
            entity.HasIndex(order => new { order.CustomerId, order.IdempotencyKey })
                .IsUnique().HasDatabaseName(IdempotencyIndex);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(order => order.CustomerId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.Property(order => order.OrderNumber).HasMaxLength(26);
            entity.Property(order => order.RequestHash).HasMaxLength(64);
            entity.Property(order => order.ContactEmail).HasMaxLength(254);
            entity.Property(order => order.Currency).HasMaxLength(3);
            entity.Property(order => order.Status).HasConversion<string>().HasMaxLength(32);
            entity.HasMany(order => order.Items).WithOne().HasForeignKey(item => item.OrderId);
            Address(entity.OwnsOne(order => order.Delivery));
            Address(entity.OwnsOne(order => order.Billing));
            entity.Navigation(order => order.Delivery).IsRequired();
            entity.Navigation(order => order.Billing).IsRequired();
            entity.ToTable("Orders", table =>
            {
                table.HasCheckConstraint("CK_Orders_Currency", "\"Currency\" = 'EUR'");
                table.HasCheckConstraint("CK_Orders_Status", "\"Status\" = 'PendingPayment'");
                table.HasCheckConstraint("CK_Orders_Subtotal", "\"SubtotalCents\" BETWEEN 0 AND 9007199254740991");
                table.HasCheckConstraint("CK_Orders_Country", "\"Delivery_Country\" = 'DE' AND \"Billing_Country\" = 'DE'");
            });
        });

        model.Entity<OrderItem>(entity =>
        {
            entity.HasKey(item => new { item.OrderId, item.Position });
            entity.HasOne<ProductVariant>().WithMany().HasForeignKey(item => item.VariantId).OnDelete(DeleteBehavior.SetNull);
            entity.Property(item => item.ProductName).HasMaxLength(240);
            entity.ToTable("OrderItems", table => table.HasCheckConstraint("CK_OrderItems_Amounts",
                "\"Position\" > 0 AND \"Quantity\" > 0 AND \"UnitPriceCents\" >= 0 AND " +
                "\"SubtotalCents\" BETWEEN 0 AND 9007199254740991 AND " +
                "\"SubtotalCents\" = \"UnitPriceCents\"::numeric * \"Quantity\""));
        });
    }

    private static void Address(OwnedNavigationBuilder<Order, OrderAddress> address)
    {
        address.Property(value => value.FirstName).HasMaxLength(80);
        address.Property(value => value.LastName).HasMaxLength(80);
        address.Property(value => value.Street).HasMaxLength(120);
        address.Property(value => value.HouseNumber).HasMaxLength(20);
        address.Property(value => value.AddressLine2).HasMaxLength(120);
        address.Property(value => value.PostalCode).HasMaxLength(5);
        address.Property(value => value.City).HasMaxLength(100);
        address.Property(value => value.Country).HasMaxLength(2);
    }
}
