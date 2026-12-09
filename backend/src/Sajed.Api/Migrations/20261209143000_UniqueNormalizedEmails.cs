using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Sajed.Api.Migrations;

public partial class UniqueNormalizedEmails : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(name: "EmailIndex", table: "AspNetUsers");
        migrationBuilder.Sql("""
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM "AspNetUsers"
                    WHERE "NormalizedEmail" IS NOT NULL
                    GROUP BY "NormalizedEmail" HAVING COUNT(*) > 1
                ) THEN
                    RAISE EXCEPTION 'Duplicate normalized email addresses exist; resolve them before applying this migration';
                END IF;
            END $$;
            """);
        migrationBuilder.CreateIndex(
            name: "EmailIndex",
            table: "AspNetUsers",
            column: "NormalizedEmail",
            unique: true,
            filter: "\"NormalizedEmail\" IS NOT NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(name: "EmailIndex", table: "AspNetUsers");
        migrationBuilder.CreateIndex(name: "EmailIndex", table: "AspNetUsers", column: "NormalizedEmail");
    }
}
