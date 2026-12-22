using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Sajed.Api.Domain;

namespace Sajed.Api.Data;

internal static class OrderMapping
{
    internal const string IdempotencyIndex = "IX_Orders_CustomerId_IdempotencyKey";
    internal const string ReservedOrderIndex = "IX_Orders_OneReservedOrderPerCustomer";
    private const string ReservedPending = "\"Status\" = 'PendingPayment' AND \"ReservationExpiresAt\" IS NOT NULL";

    internal static void Configure(ModelBuilder model)
    {
        model.Entity<Order>(entity =>
        {
            entity.HasKey(order => order.Id);
            entity.HasIndex(order => order.OrderNumber).IsUnique();
            entity.HasIndex(order => new { order.CustomerId, order.IdempotencyKey })
                .IsUnique().HasDatabaseName(IdempotencyIndex);
            entity.HasIndex(order => order.CustomerId).IsUnique().HasFilter(ReservedPending).HasDatabaseName(ReservedOrderIndex);
            entity.HasIndex(order => new { order.ReservationExpiresAt, order.Id }).HasFilter(ReservedPending);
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
                table.HasCheckConstraint("CK_Orders_Status", """
                    ("Status" = 'PendingPayment' AND "ClosedAt" IS NULL) OR
                    ("Status" = 'Cancelled' AND "ClosedAt" >= "CreatedAt" AND "ClosedAt" IS NOT NULL
                        AND ("ReservationExpiresAt" IS NULL OR "ClosedAt" < "ReservationExpiresAt")) OR
                    ("Status" = 'Expired' AND "ReservationExpiresAt" IS NOT NULL AND "ClosedAt" IS NOT NULL
                        AND "ClosedAt" = "ReservationExpiresAt")
                    """);
                table.HasCheckConstraint("CK_Orders_ReservationExpiry", "\"ReservationExpiresAt\" IS NULL OR \"ReservationExpiresAt\" > \"CreatedAt\"");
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

        model.Entity<InventoryReservation>(entity =>
        {
            entity.HasKey(reservation => reservation.Id);
            entity.HasOne<Order>().WithMany(order => order.Reservations).HasForeignKey(reservation => reservation.OrderId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<OrderItem>().WithOne().HasForeignKey<InventoryReservation>(reservation => new { reservation.OrderId, reservation.Position })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<ProductVariant>().WithMany().HasForeignKey(reservation => reservation.VariantId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.ToTable("InventoryReservations", table =>
                table.HasCheckConstraint("CK_InventoryReservations_Quantity", "\"Quantity\" > 0"));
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
