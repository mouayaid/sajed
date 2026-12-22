using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc.Controllers;
using System.Threading.RateLimiting;
using Sajed.Api.Data;
using Sajed.Api.Domain;
using Sajed.Api.Services;

var builder = WebApplication.CreateBuilder(args);

// Keep diagnostics portable across local Windows and container environments.
// The default Windows Event Log provider can fail when a developer lacks source-registration rights.
builder.Logging.ClearProviders();
builder.Logging.AddConsole();

// Add services to the container.

builder.Services.AddControllersWithViews();
var connectionString = builder.Configuration.GetConnectionString("Catalogue");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("ConnectionStrings:Catalogue must be configured; the API never falls back to in-memory data.");
builder.Services.AddDbContext<CatalogueDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddIdentityCore<ApplicationUser>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.Password.RequiredLength = 12;
    options.Password.RequireDigit = true;
    options.Password.RequireUppercase = true;
    options.Password.RequireLowercase = true;
    options.Password.RequireNonAlphanumeric = true;
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    options.SignIn.RequireConfirmedEmail = true;
})
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<CatalogueDbContext>()
    .AddSignInManager()
    .AddDefaultTokenProviders();
builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies(options =>
{
    options.ApplicationCookie!.Configure(cookie =>
    {
        cookie.Cookie.Name = "sajed.auth";
        cookie.Cookie.HttpOnly = true;
        cookie.Cookie.SameSite = SameSiteMode.Lax;
        cookie.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        cookie.Events.OnRedirectToLogin = context => { context.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
        cookie.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };
    });
});
builder.Services.AddAuthorization();
builder.Services.AddScoped<ShoppingCartService>();
builder.Services.AddScoped<OrderService>();
builder.Services.AddScoped<IInventoryClock, InventoryClock>();
builder.Services.AddOptions<InventoryOptions>().BindConfiguration("Inventory")
    .Validate(options => options.ReservationMinutes is >= 1 and <= 120, "Inventory:ReservationMinutes must be between 1 and 120.")
    .Validate(options => options.ExpirySweepSeconds is >= 1 and <= 300, "Inventory:ExpirySweepSeconds must be between 1 and 300.")
    .ValidateOnStart();
builder.Services.AddHostedService<ReservationExpiryWorker>();
builder.Services.AddAntiforgery(options => options.HeaderName = "X-CSRF-TOKEN");
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(builder.Environment.ContentRootPath, ".keys")));
if (builder.Environment.IsDevelopment())
    builder.Services.AddScoped<IEmailSender, DevelopmentEmailSender>();
else
    builder.Services.AddScoped<IEmailSender, UnavailableEmailSender>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", context =>
    {
        var action = context.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
        return RateLimitPartition.GetFixedWindowLimiter(
            (context.Connection.RemoteIpAddress, action?.ControllerName, action?.ActionName),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
});

var app = builder.Build();
// Validate before startup can migrate or seed the database.
_ = app.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<InventoryOptions>>().Value;

if (!app.Environment.IsDevelopment())
    throw new InvalidOperationException("Ein Produktions-E-Mail-Anbieter muss konfiguriert werden; der Development-Dateiversand ist außerhalb von Development deaktiviert.");

await using (var scope = app.Services.CreateAsyncScope())
{
    var database = scope.ServiceProvider.GetRequiredService<CatalogueDbContext>();
    await database.Database.MigrateAsync();
    await CatalogueSeeder.SeedAsync(database);
    var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
    foreach (var role in new[] { AuthRoles.Customer, AuthRoles.Administrator })
    {
        if (!await roleManager.RoleExistsAsync(role))
            RequireIdentitySuccess(await roleManager.CreateAsync(new IdentityRole(role)), "Authentication role creation");
    }

    var adminEmail = app.Configuration["SAJED_ADMIN_EMAIL"];
    var adminPassword = app.Configuration["SAJED_ADMIN_PASSWORD"];
    if (!string.IsNullOrWhiteSpace(adminEmail) && !string.IsNullOrWhiteSpace(adminPassword))
    {
        adminEmail = adminEmail.Trim();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var admin = await userManager.FindByEmailAsync(adminEmail);
        if (admin is not null)
        {
            if (!await userManager.IsInRoleAsync(admin, AuthRoles.Administrator))
                throw new InvalidOperationException("Administrator provisioning refused: the configured email belongs to an existing non-administrator account.");
        }
        else
        {
            // Identity uses this scoped DbContext for both writes. Commit only after the role is assigned.
            await using var transaction = await database.Database.BeginTransactionAsync();
            admin = new ApplicationUser { UserName = adminEmail, Email = adminEmail, EmailConfirmed = true };
            RequireIdentitySuccess(await userManager.CreateAsync(admin, adminPassword), "Administrator account creation");
            RequireIdentitySuccess(await userManager.AddToRoleAsync(admin, AuthRoles.Administrator), "Administrator role assignment");
            await transaction.CommitAsync();
        }
    }
}

// Configure the HTTP request pipeline.
app.UseRouting();
app.Use(async (context, next) =>
{
    var path = context.Request.Path;
    if (path.StartsWithSegments("/api/checkout") || path.StartsWithSegments("/api/orders") ||
        string.Equals(path.Value?.TrimEnd('/'), "/api/auth/me", StringComparison.OrdinalIgnoreCase))
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.CacheControl = "private, no-store";
            return Task.CompletedTask;
        });
    }
    await next(context);
});
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (AntiforgeryValidationException)
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        await context.Response.WriteAsJsonAsync(new { message = "Ungültiges Sicherheits-Token." });
    }
});

app.MapControllers();

app.Run();

static void RequireIdentitySuccess(IdentityResult result, string operation)
{
    if (!result.Succeeded)
        throw new InvalidOperationException($"{operation} failed ({string.Join(", ", result.Errors.Select(error => error.Code))}).");
}
