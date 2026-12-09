using Microsoft.EntityFrameworkCore;
using Sajed.Api.Data;

var builder = WebApplication.CreateBuilder(args);

// Keep diagnostics portable across local Windows and container environments.
// The default Windows Event Log provider can fail when a developer lacks source-registration rights.
builder.Logging.ClearProviders();
builder.Logging.AddConsole();

// Add services to the container.

builder.Services.AddControllers();
var connectionString = builder.Configuration.GetConnectionString("Catalogue");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("ConnectionStrings:Catalogue must be configured; the API never falls back to in-memory data.");
builder.Services.AddDbContext<CatalogueDbContext>(options => options.UseNpgsql(connectionString));

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    var database = scope.ServiceProvider.GetRequiredService<CatalogueDbContext>();
    await database.Database.MigrateAsync();
    await CatalogueSeeder.SeedAsync(database);
}

// Configure the HTTP request pipeline.
app.UseAuthorization();

app.MapControllers();

app.Run();
