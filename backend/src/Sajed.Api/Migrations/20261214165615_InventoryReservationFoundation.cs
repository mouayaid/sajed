using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Sajed.Api.Migrations
{
    /// <inheritdoc />
    public partial class InventoryReservationFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ClosedAt",
                table: "Orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ReservationExpiresAt",
                table: "Orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "InventoryReservations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    VariantId = table.Column<string>(type: "text", nullable: true),
                    Quantity = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InventoryReservations", x => x.Id);
                    table.CheckConstraint("CK_InventoryReservations_Quantity", "\"Quantity\" > 0");
                    table.ForeignKey(
                        name: "FK_InventoryReservations_OrderItems_OrderId_Position",
                        columns: x => new { x.OrderId, x.Position },
                        principalTable: "OrderItems",
                        principalColumns: new[] { "OrderId", "Position" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_InventoryReservations_Orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "Orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_InventoryReservations_ProductVariants_VariantId",
                        column: x => x.VariantId,
                        principalTable: "ProductVariants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Orders_OneReservedOrderPerCustomer",
                table: "Orders",
                column: "CustomerId",
                unique: true,
                filter: "\"Status\" = 'PendingPayment' AND \"ReservationExpiresAt\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_ReservationExpiresAt_Id",
                table: "Orders",
                columns: new[] { "ReservationExpiresAt", "Id" },
                filter: "\"Status\" = 'PendingPayment' AND \"ReservationExpiresAt\" IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_ReservationExpiry",
                table: "Orders",
                sql: "\"ReservationExpiresAt\" IS NULL OR \"ReservationExpiresAt\" > \"CreatedAt\"");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders",
                sql: "(\"Status\" = 'PendingPayment' AND \"ClosedAt\" IS NULL) OR\n(\"Status\" = 'Cancelled' AND \"ClosedAt\" >= \"CreatedAt\" AND \"ClosedAt\" IS NOT NULL\n    AND (\"ReservationExpiresAt\" IS NULL OR \"ClosedAt\" < \"ReservationExpiresAt\")) OR\n(\"Status\" = 'Expired' AND \"ReservationExpiresAt\" IS NOT NULL AND \"ClosedAt\" IS NOT NULL\n    AND \"ClosedAt\" = \"ReservationExpiresAt\")");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryReservations_OrderId_Position",
                table: "InventoryReservations",
                columns: new[] { "OrderId", "Position" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_InventoryReservations_VariantId",
                table: "InventoryReservations",
                column: "VariantId");

            migrationBuilder.Sql("""
                CREATE FUNCTION sajed_available_stock(variant_id text, physical_stock integer, as_of timestamptz)
                RETURNS integer
                LANGUAGE plpgsql STABLE STRICT
                AS $$
                DECLARE available bigint;
                BEGIN
                    SELECT physical_stock - COALESCE(SUM(r."Quantity"), 0) INTO available
                    FROM "InventoryReservations" r
                    JOIN "Orders" o ON o."Id" = r."OrderId"
                    WHERE r."VariantId" = variant_id AND o."Status" = 'PendingPayment'
                        AND o."ReservationExpiresAt" > as_of;
                    -- Physical stock may be corrected below active reservations. Reads must keep
                    -- working; the expiry worker reports oversold variants separately.
                    RETURN GREATEST(available, 0)::integer;
                END;
                $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Task 21 only knows PendingPayment. Rewriting closed orders would reactivate them.
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM "Orders" WHERE "Status" <> 'PendingPayment') THEN
                        RAISE EXCEPTION 'Cannot revert InventoryReservationFoundation: expired or cancelled orders exist and cannot be represented by the previous schema.'
                            USING ERRCODE = '55000';
                    END IF;
                END;
                $$;
                """);

            migrationBuilder.Sql("DROP FUNCTION sajed_available_stock(text, integer, timestamptz);");

            migrationBuilder.DropTable(
                name: "InventoryReservations");

            migrationBuilder.DropIndex(
                name: "IX_Orders_OneReservedOrderPerCustomer",
                table: "Orders");

            migrationBuilder.DropIndex(
                name: "IX_Orders_ReservationExpiresAt_Id",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_ReservationExpiry",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ClosedAt",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ReservationExpiresAt",
                table: "Orders");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_Status",
                table: "Orders",
                sql: "\"Status\" = 'PendingPayment'");
        }
    }
}
