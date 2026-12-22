using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Sajed.Api.Data;
using Sajed.Api.Services;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/catalogue")]
public sealed class CatalogueController(CatalogueDbContext db, IInventoryClock clock) : ControllerBase
{
    [HttpGet("categories")]
    public async Task<ActionResult<IReadOnlyList<CategoryDto>>> Categories(CancellationToken cancellationToken)
    {
        var categories = await db.Categories.AsNoTracking().Where(x => x.IsActive)
            .OrderBy(x => x.DisplayOrder).ThenBy(x => x.Slug)
            .Select(x => new CategoryDto(x.Id, x.Name, x.Slug, x.Description, x.DisplayOrder, x.ParentCategoryId))
            .ToListAsync(cancellationToken);
        return Ok(categories);
    }

    [HttpGet("products")]
    public async Task<ActionResult<ProductPageDto>> Products([FromQuery] string[]? category,
        [FromQuery] string? q,
        [FromQuery] long? minPriceCents = null, [FromQuery] long? maxPriceCents = null, [FromQuery] bool inStockOnly = false,
        [FromQuery] string? sort = null, [FromQuery] bool featuredOnly = false, [FromQuery] string? availability = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 12, CancellationToken cancellationToken = default)
    {
        if (page < 1 || page > 1_000_000 || pageSize is < 1 or > 100) return BadRequest("page and pageSize are out of range.");
        if (q is { Length: > 200 }) return BadRequest("q is too long.");
        if (availability is not null && availability is not ("unavailable" or "out-of-stock" or "low-stock" or "in-stock")) return BadRequest("availability is invalid.");
        if (minPriceCents is < 0 || maxPriceCents is < 0 || minPriceCents > maxPriceCents) return BadRequest("price bounds are invalid.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        var now = await clock.UtcNowAsync(cancellationToken);
        var query = VisibleProducts();
        if (featuredOnly) query = query.Where(x => x.IsFeatured);
        var categories = category?.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray() ?? [];
        if (categories.Length > 0) query = query.Where(x => x.ProductCategories.Any(pc => categories.Contains(pc.Category.Slug) && pc.Category.IsActive));
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLowerInvariant();
            var equivalent = term.Replace("ä", "ae").Replace("ö", "oe").Replace("ü", "ue").Replace("ß", "ss");
            query = query.Where(x => x.Name.ToLower().Contains(term) || x.ShortDescription.ToLower().Contains(term) ||
                x.Description.ToLower().Contains(term) || x.ProductCategories.Any(pc => pc.Category.IsActive && pc.Category.Name.ToLower().Contains(term)) ||
                x.Options.Any(o => o.Name.ToLower().Contains(term) || o.Values.Any(v => v.Label.ToLower().Contains(term))) ||
                x.Variants.Any(v => v.IsActive && v.Sku.ToLower().Contains(term)) ||
                x.Attributes.Any(a => (a.Name + " " + a.Value).ToLower().Contains(term)) ||
                x.Name.ToLower().Replace("ä", "ae").Replace("ö", "oe").Replace("ü", "ue").Replace("ß", "ss").Contains(equivalent) ||
                x.ShortDescription.ToLower().Replace("ä", "ae").Replace("ö", "oe").Replace("ü", "ue").Replace("ß", "ss").Contains(equivalent) ||
                x.Description.ToLower().Replace("ä", "ae").Replace("ö", "oe").Replace("ü", "ue").Replace("ß", "ss").Contains(equivalent));
        }
        if (minPriceCents is not null || maxPriceCents is not null)
            query = query.Where(x => x.Variants.Any(v => v.IsActive && (minPriceCents == null || v.PriceCents >= minPriceCents) && (maxPriceCents == null || v.PriceCents <= maxPriceCents)));
        if (inStockOnly) query = query.Where(x => x.Variants.Any(v => v.IsActive && db.AvailableStock(v.Id, v.StockQuantity, now) > 0));
        if (availability is not null)
        {
            var active = query.Where(x => x.Variants.Any(v => v.IsActive));
            query = availability switch
            {
                "unavailable" => query.Where(x => !x.Variants.Any(v => v.IsActive)),
                "out-of-stock" => active.Where(x => x.Variants.Where(v => v.IsActive).Sum(v => (long)db.AvailableStock(v.Id, v.StockQuantity, now)) == 0),
                "low-stock" => active.Where(x => x.Variants.Where(v => v.IsActive).Sum(v => (long)db.AvailableStock(v.Id, v.StockQuantity, now)) > 0 &&
                    x.Variants.Where(v => v.IsActive).Sum(v => (long)db.AvailableStock(v.Id, v.StockQuantity, now)) <= 5),
                _ => active.Where(x => x.Variants.Where(v => v.IsActive).Sum(v => (long)db.AvailableStock(v.Id, v.StockQuantity, now)) > 5),
            };
        }
        var termForScore = q?.Trim().ToLowerInvariant().Replace("\u00e4", "ae").Replace("\u00f6", "oe").Replace("\u00fc", "ue").Replace("\u00df", "ss") ?? "";
        query = !string.IsNullOrWhiteSpace(q)
            ? query.OrderByDescending(x => (x.Name.ToLower().Contains(termForScore) ? 100 : 0) +
                (x.ShortDescription.ToLower().Contains(termForScore) ? 30 : 0) +
                (x.Description.ToLower().Contains(termForScore) ? 10 : 0) +
                (x.ProductCategories.Any(pc => pc.Category.IsActive && pc.Category.Name.ToLower().Contains(termForScore)) ? 60 : 0) +
                (x.Attributes.Any(a => (a.Name + " " + a.Value).ToLower().Contains(termForScore)) ? 50 : 0) +
                (x.Variants.Any(v => v.IsActive && v.Sku.ToLower().Contains(termForScore)) ? 80 : 0) +
                (x.Options.Any(o => o.Name.ToLower().Contains(termForScore) || o.Values.Any(v => v.Label.ToLower().Contains(termForScore))) ? 40 : 0))
                .ThenByDescending(x => x.CreatedAt).ThenBy(x => x.Slug)
            : sort switch { "name-asc" => query.OrderBy(x => x.Name), "name-desc" => query.OrderByDescending(x => x.Name), "price-asc" => query.OrderBy(x => x.Variants.Where(v => v.IsActive).Min(v => (long?)v.PriceCents)), "price-desc" => query.OrderByDescending(x => x.Variants.Where(v => v.IsActive).Min(v => (long?)v.PriceCents)), _ => query.OrderByDescending(x => x.CreatedAt) };
        var total = await query.CountAsync(cancellationToken);
        var products = await query.Include(x => x.ProductCategories).ThenInclude(pc => pc.Category).Include(x => x.Images)
            .Include(x => x.Attributes).Include(x => x.Options).ThenInclude(o => o.Values).Include(x => x.Variants).ThenInclude(v => v.VariantOptions)
            .Skip(checked((page - 1) * pageSize)).Take(pageSize).ToListAsync(cancellationToken);
        var stocks = await ReadStocksAsync(products, now, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(new ProductPageDto(products.Select(product => Map(product, stocks)).ToArray(), page, pageSize, total, (int)Math.Ceiling(total / (double)pageSize)));
    }

    [HttpGet("products/{slug}")]
    public async Task<ActionResult<ProductDto>> Product(string slug, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        var now = await clock.UtcNowAsync(cancellationToken);
        var product = await VisibleProducts().Where(x => x.Slug == slug).Include(x => x.ProductCategories).ThenInclude(pc => pc.Category).Include(x => x.Images)
            .Include(x => x.Attributes).Include(x => x.Options).ThenInclude(o => o.Values).Include(x => x.Variants).ThenInclude(v => v.VariantOptions)
            .SingleOrDefaultAsync(cancellationToken);
        if (product is null) return NotFound();
        var stocks = await ReadStocksAsync([product], now, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(Map(product, stocks));
    }

    private IQueryable<Domain.Product> VisibleProducts() => db.Products.AsNoTracking().Where(x => x.Status == "published");

    private Task<Dictionary<string, int>> ReadStocksAsync(IEnumerable<Domain.Product> products, DateTimeOffset now, CancellationToken ct)
    {
        var ids = products.Select(product => product.Id).ToArray();
        return db.ProductVariants.Where(variant => ids.Contains(variant.ProductId))
            .Select(variant => new { variant.Id, Stock = db.AvailableStock(variant.Id, variant.StockQuantity, now) })
            .ToDictionaryAsync(variant => variant.Id, variant => variant.Stock, ct);
    }

    private static ProductDto Map(Domain.Product product, Dictionary<string, int> stocks) => new(product.Id, product.Name, product.Slug, product.ShortDescription, product.Description,
        product.ProductCategories.Where(pc => pc.Category.IsActive).Select(pc => pc.CategoryId).ToArray(),
        product.Images.OrderBy(i => i.DisplayOrder).Select(i => new ImageDto(i.Id, i.Src, i.Alt, i.DisplayOrder, i.IsPrimary)).ToArray(),
        product.Attributes.OrderBy(a => a.Id).Select(a => new AttributeDto(a.Name, a.Value)).ToArray(),
        product.Options.OrderBy(o => o.DisplayOrder).Select(o => new OptionDto(o.Id, o.Name, o.Values.OrderBy(v => v.DisplayOrder).Select(v => new OptionValueDto(v.Id, v.Label)).ToArray())).ToArray(),
        product.Variants.Select(v => new VariantDto(v.Id, v.Sku, v.PriceCents, v.ComparisonPriceCents, v.IsActive ? stocks[v.Id] : 0, v.IsActive, v.IsDefault, v.ImageId,
            v.VariantOptions.ToDictionary(vo => vo.ProductOptionId, vo => vo.OptionValueId))).ToArray(), product.Status, product.IsFeatured, product.CreatedAt, product.UpdatedAt);
}

public sealed record CategoryDto(string Id, string Name, string Slug, string Description, int DisplayOrder, string? ParentCategoryId);
public sealed record ImageDto(string Id, string Src, string Alt, int DisplayOrder, bool IsPrimary);
public sealed record AttributeDto(string Name, string Value);
public sealed record OptionValueDto(string Id, string Label);
public sealed record OptionDto(string Id, string Name, IReadOnlyList<OptionValueDto> Values);
public sealed record VariantDto(string Id, string Sku, long PriceCents, long? ComparisonPriceCents, int StockQuantity, bool IsActive, bool IsDefault, string? ImageId, IReadOnlyDictionary<string, string> SelectedOptions);
public sealed record ProductDto(string Id, string Name, string Slug, string ShortDescription, string Description, IReadOnlyList<string> CategoryIds, IReadOnlyList<ImageDto> Images, IReadOnlyList<AttributeDto> Attributes, IReadOnlyList<OptionDto> Options, IReadOnlyList<VariantDto> Variants, string Status, bool IsFeatured, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
public sealed record ProductPageDto(IReadOnlyList<ProductDto> Items, int Page, int PageSize, int TotalItems, int TotalPages);
