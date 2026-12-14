using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Sajed.Api.Migrations
{
    /// <inheritdoc />
    public partial class OrderManagementFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Orders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderNumber = table.Column<string>(type: "character varying(26)", maxLength: 26, nullable: false),
                    CustomerId = table.Column<string>(type: "text", nullable: false),
                    IdempotencyKey = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ContactEmail = table.Column<string>(type: "character varying(254)", maxLength: 254, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Currency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    SubtotalCents = table.Column<long>(type: "bigint", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Delivery_FirstName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Delivery_LastName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Delivery_Street = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Delivery_HouseNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Delivery_AddressLine2 = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    Delivery_PostalCode = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false),
                    Delivery_City = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Delivery_Country = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                    Billing_FirstName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Billing_LastName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Billing_Street = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Billing_HouseNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Billing_AddressLine2 = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    Billing_PostalCode = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false),
                    Billing_City = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Billing_Country = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Orders", x => x.Id);
                    table.CheckConstraint("CK_Orders_Country", "\"Delivery_Country\" = 'DE' AND \"Billing_Country\" = 'DE'");
                    table.CheckConstraint("CK_Orders_Currency", "\"Currency\" = 'EUR'");
                    table.CheckConstraint("CK_Orders_Status", "\"Status\" = 'PendingPayment'");
                    table.CheckConstraint("CK_Orders_Subtotal", "\"SubtotalCents\" BETWEEN 0 AND 9007199254740991");
                    table.ForeignKey(
                        name: "FK_Orders_AspNetUsers_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "OrderItems",
                columns: table => new
                {
                    OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    VariantId = table.Column<string>(type: "text", nullable: true),
                    ProductName = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    VariantDescription = table.Column<string>(type: "text", nullable: false),
                    Sku = table.Column<string>(type: "text", nullable: false),
                    UnitPriceCents = table.Column<long>(type: "bigint", nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false),
                    SubtotalCents = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OrderItems", x => new { x.OrderId, x.Position });
                    table.CheckConstraint("CK_OrderItems_Amounts", "\"Position\" > 0 AND \"Quantity\" > 0 AND \"UnitPriceCents\" >= 0 AND \"SubtotalCents\" BETWEEN 0 AND 9007199254740991 AND \"SubtotalCents\" = \"UnitPriceCents\"::numeric * \"Quantity\"");
                    table.ForeignKey(
                        name: "FK_OrderItems_Orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "Orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_OrderItems_ProductVariants_VariantId",
                        column: x => x.VariantId,
                        principalTable: "ProductVariants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_OrderItems_VariantId",
                table: "OrderItems",
                column: "VariantId");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_CustomerId_IdempotencyKey",
                table: "Orders",
                columns: new[] { "CustomerId", "IdempotencyKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Orders_OrderNumber",
                table: "Orders",
                column: "OrderNumber",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "OrderItems");

            migrationBuilder.DropTable(
                name: "Orders");
        }
    }
}
