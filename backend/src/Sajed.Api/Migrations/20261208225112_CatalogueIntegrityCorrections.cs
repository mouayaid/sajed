using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Sajed.Api.Migrations
{
    /// <inheritdoc />
    public partial class CatalogueIntegrityCorrections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_VariantOptions_VariantId_ProductOptionId",
                table: "VariantOptions",
                columns: new[] { "VariantId", "ProductOptionId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ProductVariants_ProductId",
                table: "ProductVariants",
                column: "ProductId",
                unique: true,
                filter: "\"IsActive\" = TRUE AND \"IsDefault\" = TRUE");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_VariantOptions_VariantId_ProductOptionId",
                table: "VariantOptions");

            migrationBuilder.DropIndex(
                name: "IX_ProductVariants_ProductId",
                table: "ProductVariants");
        }
    }
}
