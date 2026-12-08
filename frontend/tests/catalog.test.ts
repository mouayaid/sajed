import assert from "node:assert/strict";
import { test } from "node:test";
import { storeConfig } from "../src/config/store";
import { mockCategories } from "../src/data/mock-categories";
import { mockProducts } from "../src/data/mock-products";
import { cataloguePageHref, parseCataloguePage } from "../src/lib/catalogue-pagination";
import { cataloguePassthroughLimits, formatPriceParam, normalizeCatalogueQuery, parseEuroCents, resetCatalogueFilters } from "../src/lib/catalogue-query";
import { formatCurrency } from "../src/lib/format";
import {
  formatProductPrice,
  getActiveVariants,
  getDefaultVariant,
  getMaximumVariantPrice,
  getMinimumVariantPrice,
  getPrimaryImage,
  getProductAvailability,
  getProductPriceRange,
  getTotalActiveStock,
  getVariantAvailability,
  getVariantBySelectedOptions,
  getVariantImage,
  hasSelectableOptions,
  hasVaryingPrices,
} from "../src/lib/product-utils";
import { catalogService, createMockCatalogService } from "../src/services/catalog.service";
import type { Category } from "../src/types/category";
import type { Product, ProductImage } from "../src/types/product";

function fixture(slug: string): Product {
  const product = mockProducts.find((entry) => entry.slug === slug);
  assert.ok(product, `Missing product fixture: ${slug}`);
  return product;
}

function assertUnique<T>(values: readonly T[]) {
  assert.equal(new Set(values).size, values.length);
}

const mug = fixture("keramik-tasse");
const belt = fixture("guertel");
const wallet = fixture("geldboerse");
const slugs = (products: readonly Product[]) => products.map((product) => product.slug);

test("accepts only canonical positive safe integers as explicit catalogue pages", () => {
  assert.equal(parseCataloguePage(undefined), 1);
  assert.equal(parseCataloguePage("1"), 1);
  assert.equal(parseCataloguePage("2"), 2);
  assert.equal(parseCataloguePage("9007199254740991"), Number.MAX_SAFE_INTEGER);

  for (const invalid of ["", "0", "-1", "2.0", "1e1", "02", "+2", " 2", "2\n", "9007199254740992", ["2"], ["1", "2"]]) {
    assert.equal(parseCataloguePage(invalid), null);
  }
});

test("builds clean page links while retaining repeated, empty, and encoded query values", () => {
  const query = { page: ["1", "2"], tag: ["Grün & Blau", "Natur"], empty: "", omitted: undefined };
  assert.equal(cataloguePageHref("/produkte", query, 1), "/produkte?tag=Gr%C3%BCn+%26+Blau&tag=Natur&empty=");
  assert.equal(cataloguePageHref("/produkte", query, 2), "/produkte?tag=Gr%C3%BCn+%26+Blau&tag=Natur&empty=&page=2");
  assert.equal(cataloguePageHref("/produkte", { page: "1" }, 1), "/produkte");
});

test("parses euro bounds as safe integer cents and formats canonical URL amounts", () => {
  for (const [input, cents, canonical] of [
    [" 012,90 ", 1290, "12.9"], ["0", 0, "0"], ["12.09", 1209, "12.09"],
    ["90071992547409,91", Number.MAX_SAFE_INTEGER, "90071992547409.91"],
  ] as const) {
    assert.equal(parseEuroCents(input), cents);
    assert.equal(formatPriceParam(cents), canonical);
  }
  for (const invalid of ["-1", "€10", "1,111", "1.234,56", "1e2", "10.", ["10", "20"], "90071992547409.92"]) {
    assert.equal(parseEuroCents(invalid), null);
  }
  assert.equal(parseEuroCents(undefined), undefined);
  assert.equal(parseEuroCents("  "), undefined);
});

test("normalizes repeated, invalid and default filter parameters without losing unrelated values", () => {
  const categories = ["geschenke", "mode-accessoires"];
  const query = {
    category: ["geschenke", "missing", "geschenke", "mode-accessoires"],
    minPrice: "20,00", maxPrice: "10", inStock: ["true", "false"], sort: "newest", tag: ["a", "b"], page: "2",
  };
  const state = normalizeCatalogueQuery(query, categories);
  assert.equal(state.needsRedirect, true);
  assert.deepEqual(state.categorySlugs, categories);
  assert.deepEqual(state.priceErrors, { min: true, max: true, reversed: true });
  assert.equal(state.inStockOnly, false);
  assert.equal(state.sort, "newest");
  assert.equal(cataloguePageHref("/produkte", state.canonical, 2), "/produkte?tag=a&tag=b&category=geschenke&category=mode-accessoires&page=2");
  assert.equal(normalizeCatalogueQuery(state.canonical, categories).needsRedirect, false);

  const category = normalizeCatalogueQuery({ category: "geschenke", minPrice: "oops", maxPrice: "5.5", sort: "price-desc", inStock: "true" }, []);
  assert.equal(category.minPriceCents, undefined);
  assert.equal(category.maxPriceCents, 550);
  assert.equal(category.inStockOnly, true);
  assert.equal(cataloguePageHref("/kategorien/geschenke", category.canonical, 1), "/kategorien/geschenke?maxPrice=5.5&inStock=true&sort=price-desc");
  assert.equal(cataloguePageHref("/kategorien/geschenke", resetCatalogueFilters(category.canonical), 1), "/kategorien/geschenke?sort=price-desc");
});

test("preserves repeated tracking values and unrelated names that overlap native form properties", () => {
  const query = {
    requestSubmit: "campaign", reset: "analytics", submit: "source", action: "share",
    method: "tag", elements: "tile", tag: ["a", "b"],
  };
  const { canonical, needsRedirect } = normalizeCatalogueQuery(query, []);
  assert.equal(needsRedirect, false);
  assert.equal(cataloguePageHref("/produkte", canonical, 1),
    "/produkte?requestSubmit=campaign&reset=analytics&submit=source&action=share&method=tag&elements=tile&tag=a&tag=b");
});

test("limits passthrough pair count and string lengths without counting catalogue parameters", () => {
  assert.deepEqual(cataloguePassthroughLimits, { pairs: 32, keyLength: 128, valueLength: 512, encodedBytes: 4096 });
  const key = "k".repeat(128);
  const value = "v".repeat(512);
  const query = {
    [key + "k"]: "oversized key",
    [key]: [value + "v", value],
    tag: Array.from({ length: 33 }, (_, index) => String(index)),
    category: ["geschenke", "mode-accessoires"],
    minPrice: "10", maxPrice: "20", inStock: "true", sort: "price-desc", page: "2",
  };
  const state = normalizeCatalogueQuery(query, query.category);
  assert.equal(state.needsRedirect, true);
  assert.deepEqual(state.canonical[key], [value]);
  assert.equal(state.canonical[key + "k"], undefined);
  assert.deepEqual(state.canonical.tag, query.tag.slice(0, 31));
  assert.deepEqual(state.categorySlugs, query.category);
  assert.equal(state.minPriceCents, 1000);
  assert.equal(state.maxPriceCents, 2000);
  assert.equal(state.inStockOnly, true);
  assert.equal(state.sort, "price-desc");
  assert.equal(state.canonical.page, "2");
  assert.equal(normalizeCatalogueQuery(state.canonical, query.category).needsRedirect, false);
});

test("rejects own prototype names before counting passthrough pairs", () => {
  const reserved = ["constructor", "__proto__", "prototype", "toString", "valueOf", "hasOwnProperty"];
  const tag = Array.from({ length: 33 }, (_, index) => String(index));
  const input = Object.fromEntries([
    ...reserved.map((key) => [key, ["first", "second"]]),
    ["tag", tag],
    ["inStock", "true"],
  ]);
  const result = normalizeCatalogueQuery(input, []);
  assert.equal(result.needsRedirect, true);
  assert.equal(result.inStockOnly, true);
  assert.deepEqual(result.canonical.tag, tag.slice(0, 32));
  assert.ok(reserved.every((key) => !Object.hasOwn(result.canonical, key)));
  assert.equal(normalizeCatalogueQuery(result.canonical, []).needsRedirect, false);
});

test("validates runtime values without reading inherited properties or accessors", () => {
  const input: Record<string, unknown> = Object.assign(Object.create({ sort: "price-desc", category: ["geschenke"], inherited: "no" }), {
    page: 2,
    minPrice: { value: "10" },
    maxPrice: "22",
    inStock: true,
    mixed: ["first", function unexpected() {}],
    sparse: Array(1),
    nil: null,
    nested: [["first"]],
    tag: ["first", ""],
  });
  Object.defineProperty(input, "accessor", { enumerable: true, get: () => assert.fail("query getter invoked") });
  const result = normalizeCatalogueQuery(input, ["geschenke"]);
  assert.equal(result.needsRedirect, true);
  assert.equal(result.sort, "newest");
  assert.deepEqual(result.categorySlugs, []);
  assert.equal(result.inStockOnly, false);
  assert.equal(result.maxPriceCents, 2200);
  assert.equal(cataloguePageHref("/produkte", result.canonical, 1), "/produkte?tag=first&tag=&maxPrice=22");
  assert.equal(normalizeCatalogueQuery(result.canonical, []).needsRedirect, false);
});

test("bounds encoded query bytes including separators and keeps later values that fit", () => {
  const first = "ä".repeat(512);
  const longer = "b".repeat(512);
  const exact = "c".repeat(504);
  const query = { x: [first, longer, longer, exact, "last"], category: "geschenke" };
  const state = normalizeCatalogueQuery(query, ["geschenke"]);
  // x= plus 512 encoded umlauts is 3074 bytes, leaving 1022 with the separators.
  assert.deepEqual(state.canonical.x, [first, longer, exact]);
  assert.equal(cataloguePageHref("/produkte", { x: state.canonical.x }, 1).split("?")[1].length, 4096);
  assert.equal(state.needsRedirect, true);
  assert.equal(normalizeCatalogueQuery(state.canonical, ["geschenke"]).needsRedirect, false);
});

test("paginates all published products without overlap and includes sold-out inventory", async () => {
  const soldOut = fixture("schluesselanhaenger");
  const [first, last] = await Promise.all([catalogService.getProducts(), catalogService.getProducts({ page: 2 })]);
  assert.equal(first.totalItems, last.totalItems);
  assert.equal(first.totalPages, 2);
  assert.equal(first.items.length, 12);
  assert.equal(last.items.length, 12);
  const products = [...first.items, ...last.items];
  assert.equal(products.length, first.totalItems);
  assertUnique(slugs(products));
  assert.deepEqual(first.items[0], soldOut);
  assert.equal(getProductAvailability(soldOut), "out-of-stock");
  assert.equal(last.items.at(-1)?.id, mug.id);

  const empty = createMockCatalogService(mockCategories, [{ ...soldOut, status: "draft" }, { ...mug, status: "archived" }]);
  assert.deepEqual(await empty.getProducts(), { items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 });
});

test("fixtures have six active root categories and four primary products per category", () => {
  assert.deepEqual(mockCategories.map((category) => category.slug), [
    "haushalt-wohnen", "mode-accessoires", "elektronik-zubehoer",
    "reise-freizeit", "buero-schreibwaren", "geschenke",
  ]);
  assertUnique(mockCategories.map((category) => category.id));
  assert.equal(mockProducts.length, 24);
  assertUnique(mockProducts.map((product) => product.id));
  assertUnique(slugs(mockProducts));

  const categoryIds = new Set(mockCategories.map((category) => category.id));
  for (const category of mockCategories) {
    assert.ok(category.isActive);
    assert.equal(category.parentCategoryId, undefined);
    assert.equal(category.image, undefined);
    assert.equal(mockProducts.filter((product) => product.categoryIds[0] === category.id).length, 4);
  }
  for (const product of mockProducts) {
    assert.ok(product.categoryIds.length > 0);
    assertUnique(product.categoryIds);
    assert.ok(product.categoryIds.every((id) => categoryIds.has(id)));
  }
  assert.equal(mockProducts.filter((product) => product.categoryIds.length > 1).length, 13);
  assert.equal(mockProducts.filter((product) => product.isFeatured).length, 6);
});

test("fixture variants have valid inventory, identities, selections, images, and timestamps", () => {
  const variants = mockProducts.flatMap((product) => product.variants);
  assertUnique(variants.map((variant) => variant.id));
  assertUnique(variants.map((variant) => variant.sku));
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;

  for (const product of mockProducts) {
    assert.equal(product.status, "published");
    assert.match(product.createdAt, timestamp);
    assert.match(product.updatedAt, timestamp);
    assert.ok(Number.isFinite(Date.parse(product.createdAt)));
    assert.ok(Date.parse(product.updatedAt) >= Date.parse(product.createdAt));
    const exampleImages: Record<string, number> = { "bambus-organizer": 1, aufbewahrungskorb: 2 };
    assert.equal(product.images.length, exampleImages[product.slug] ?? 0);
    assertUnique(product.images.map(({ id }) => id));
    assertUnique(product.images.map(({ displayOrder }) => displayOrder));
    assert.equal(product.images.filter(({ isPrimary }) => isPrimary).length, Number(product.images.length > 0));
    for (const { src, alt, displayOrder } of product.images) {
      assert.match(src, /^\/images\/products\/[a-z-]+\.webp$/);
      assert.ok(alt.trim());
      assert.ok(Number.isSafeInteger(displayOrder) && displayOrder > 0);
    }
    assertUnique(product.options.map((option) => option.id));
    assert.equal(product.variants.filter((variant) => variant.isDefault && variant.isActive).length, 1);
    if (product.options.length === 0) assert.equal(product.variants.length, 1);
    for (const option of product.options) assertUnique(option.values.map((value) => value.id));

    const combinations = product.variants.map((variant) => {
      assert.match(variant.sku, /^SAJ-\d{4}$/);
      assert.ok(Number.isSafeInteger(variant.priceCents) && variant.priceCents >= 0);
      assert.equal(variant.comparisonPriceCents, undefined);
      assert.ok(Number.isSafeInteger(variant.stockQuantity) && variant.stockQuantity >= 0);
      assert.equal(variant.imageId, undefined);
      assert.equal(Object.keys(variant.selectedOptions).length, product.options.length);
      return JSON.stringify(product.options.map((option) => {
        const selected = variant.selectedOptions[option.id];
        assert.ok(option.values.some((value) => value.id === selected));
        return selected;
      }));
    });
    assertUnique(combinations);
  }
  assert.equal(variants.length, 37);
});

test("active variants determine displayed prices, stock totals, and inventory states", () => {
  assert.equal(getDefaultVariant(mug)?.sku, "SAJ-0101");
  assert.equal(getActiveVariants(mug).length, 3);
  assert.deepEqual(mug.variants.map(getVariantAvailability), ["in-stock", "low-stock", "out-of-stock", "unavailable"]);
  assert.equal(getProductAvailability(mug), "in-stock");
  assert.equal(getTotalActiveStock(mug), 28);
  assert.equal(getMinimumVariantPrice(mug), 1290);
  assert.equal(getMaximumVariantPrice(mug), 1490);
  assert.deepEqual(getProductPriceRange(mug), { minCents: 1290, maxCents: 1490 });
  assert.ok(hasVaryingPrices(mug));
  assert.equal(formatProductPrice(mug), `${formatCurrency(1290)} – ${formatCurrency(1490)}`);
  assert.equal(formatProductPrice(wallet), formatCurrency(1790));
  assert.equal(hasVaryingPrices(wallet), false);
  assert.equal(getProductAvailability(wallet), "out-of-stock");
  assert.equal(getProductAvailability({ ...mug, status: "draft" }), "in-stock");

  const candle = fixture("duftkerze");
  assert.equal(getDefaultVariant(candle)?.stockQuantity, 0);
  assert.equal(getProductAvailability(candle), "low-stock");

  for (const variants of [[], mug.variants.filter((variant) => !variant.isActive)]) {
    const product = { ...mug, variants };
    assert.equal(getDefaultVariant(product), null);
    assert.deepEqual(getActiveVariants(product), []);
    assert.equal(getTotalActiveStock(product), 0);
    assert.equal(getProductAvailability(product), "unavailable");
    assert.equal(getMinimumVariantPrice(product), null);
    assert.equal(getMaximumVariantPrice(product), null);
    assert.equal(formatProductPrice(product), null);
    assert.equal(hasVaryingPrices(product), false);
  }
});

test("variant selection is exact and image selection falls back safely", () => {
  assert.ok(hasSelectableOptions(belt));
  assert.equal(hasSelectableOptions(wallet), false);
  assert.equal(getVariantBySelectedOptions(wallet, {})?.sku, "SAJ-0601");
  assert.equal(getVariantBySelectedOptions(belt, { size: "95", color: "black" })?.sku, "SAJ-0802");
  assert.equal(getVariantBySelectedOptions(belt, { size: "95", color: "brown" })?.stockQuantity, 0);
  assert.equal(getVariantBySelectedOptions(belt, { color: "brown", size: "85" }), null);
  assert.equal(getVariantBySelectedOptions(belt, { color: "black" }), null);
  assert.equal(getVariantBySelectedOptions(belt, { size: "95", color: "black", unknown: "value" }), null);
  assert.equal(getVariantBySelectedOptions(mug, { color: "clay" }), null);
  assert.equal(getPrimaryImage(mug), null);
  assert.equal(getVariantImage(mug, getDefaultVariant(mug)), null);

  // Embedded test source exercises image selection without referencing an asset.
  const image: ProductImage = {
    id: "image_a",
    src: "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'/%3E",
    alt: "Tasse",
    displayOrder: 1,
    isPrimary: false,
  };
  const primary = { ...image, id: "image_b", displayOrder: 2, isPrimary: true };
  const product = { ...mug, images: [primary, image] };
  const variant = getDefaultVariant(mug);
  assert.ok(variant);
  assert.equal(getPrimaryImage(product), primary);
  assert.equal(getPrimaryImage({ ...product, images: [{ ...primary, isPrimary: false }, image] }), image);
  assert.equal(getVariantImage(product, { ...variant, imageId: image.id }), image);
  assert.equal(getVariantImage(product, { ...variant, imageId: "missing" }), primary);
  assert.equal(getVariantImage(product), primary);
});

test("category lookups use active slugs and include secondary product memberships", async () => {
  assert.deepEqual(await catalogService.getCategories(), mockCategories);
  assert.equal((await catalogService.getCategoryBySlug("haushalt-wohnen"))?.id, mug.categoryIds[0]);
  assert.equal(await catalogService.getCategoryBySlug("missing"), null);
  assert.equal(await catalogService.getProductBySlug("missing"), null);
  assert.deepEqual(await catalogService.getProductBySlug(wallet.slug), wallet);
  assert.equal((await catalogService.getProductsByCategory("missing")).totalItems, 0);
  const gifts = await catalogService.getProductsByCategory("geschenke");
  assert.equal(gifts.totalItems, 6);
  assert.ok(slugs(gifts.items).includes(mug.slug));
  assert.ok(slugs(gifts.items).includes("premium-notizbuch"));

  const service = createMockCatalogService(
    [{ ...mockCategories[0], isActive: false }],
    [mug, { ...wallet, status: "archived", isFeatured: true }, { ...belt, status: "draft" }],
  );
  assert.deepEqual(await service.getCategories(), []);
  assert.equal(await service.getCategoryBySlug("haushalt-wohnen"), null);
  assert.equal((await service.getProductsByCategory("haushalt-wohnen")).totalItems, 0);
  assert.equal(await service.getProductBySlug(belt.slug), null);
  assert.equal(await service.getProductBySlug(wallet.slug), null);
  assert.equal((await service.searchProducts("Geldbörse")).totalItems, 0);
  assert.equal((await service.getFeaturedProducts()).totalItems, 1);
});

test("resolves nested categories only when their ancestry is visible and unambiguous", async () => {
  const [root, inactive] = mockCategories;
  const child: Category = { ...root, id: "child", slug: "child", parentCategoryId: root.id };
  const grandchild = { ...child, id: "grandchild", slug: "grandchild", parentCategoryId: child.id };
  const service = createMockCatalogService([
    root, child, grandchild, { ...inactive, isActive: false },
    { ...child, id: "hidden", slug: "hidden", parentCategoryId: inactive.id },
    { ...child, id: "orphan", slug: "orphan", parentCategoryId: "missing" },
    { ...child, id: "cycle-a", slug: "cycle-a", parentCategoryId: "cycle-b" },
    { ...child, id: "cycle-b", slug: "cycle-b", parentCategoryId: "cycle-a" },
    { ...child, id: "ambiguous-a", slug: "ambiguous" },
    { ...child, id: "ambiguous-b", slug: "ambiguous" },
    { ...child, id: "duplicate-id", slug: "duplicate-one" },
    { ...child, id: "duplicate-id", slug: "duplicate-two" },
  ], [{ ...mug, categoryIds: [child.id] }]);

  assert.deepEqual((await service.getCategories()).map(({ slug }) => slug), [child.slug, grandchild.slug, root.slug]);
  assert.deepEqual(await service.getCategoryBySlug(grandchild.slug), grandchild);
  for (const slug of ["hidden", "orphan", "cycle-a", "cycle-b", "ambiguous", "duplicate-one", "duplicate-two", "missing"]) {
    assert.equal(await service.getCategoryBySlug(slug), null);
  }
  assert.equal((await service.getProductsByCategory(root.slug)).totalItems, 0);
  assert.equal((await service.getProductsByCategory(child.slug)).totalItems, 1);
  assert.equal((await service.getProductsByCategory(grandchild.slug)).totalItems, 0);
});

test("category counts and pagination agree on direct, published memberships", async () => {
  const [category, otherCategory, emptyCategory] = mockCategories;
  const soldOut = fixture("schluesselanhaenger");
  const categoryProducts = Array.from({ length: 13 }, (_, index): Product => {
    const slug = `controlled-${String(index + 1).padStart(2, "0")}`;
    return { ...soldOut, id: slug, slug, categoryIds: [otherCategory.id, category.id, category.id] };
  });
  const service = createMockCatalogService([category, otherCategory, emptyCategory], [
    ...categoryProducts.toReversed(),
    { ...mug, categoryIds: [category.id], status: "draft" },
    { ...wallet, categoryIds: [category.id], status: "archived" },
    { ...belt, categoryIds: [otherCategory.id] },
  ]);

  const first = await service.getProductsByCategory(category.slug);
  const last = await service.getProductsByCategory(category.slug, { page: 2 });
  assert.equal(first.pageSize, 12);
  assert.equal(first.items.length, 12);
  assert.equal(last.items.length, 1);
  assert.equal(first.totalPages, 2);
  assert.equal(last.totalItems, 13);
  assert.deepEqual(slugs([...first.items, ...last.items]), slugs(categoryProducts));
  assert.ok(first.items.every((product) => getProductAvailability(product) === "out-of-stock"));
  assert.equal((await service.getProductsByCategory(category.slug, { page: 3 })).items.length, 0);
  assert.equal((await service.getProductsByCategory(emptyCategory.slug)).totalPages, 0);
  assert.equal((await service.getProductsByCategory(otherCategory.slug)).totalItems, 14);
  assert.deepEqual(await service.getCategoryProductCounts([category.id, otherCategory.id, emptyCategory.id, "missing"]),
    new Map([[category.id, 13], [otherCategory.id, 14], [emptyCategory.id, 0]]));

  const pathname = "/kategorien/haushalt-wohnen";
  const query = { page: "2", tag: ["a", "b"] };
  assert.equal(cataloguePageHref(pathname, query, last.page), pathname + "?tag=a&tag=b&page=2");
  assert.equal(cataloguePageHref(pathname, query, first.page), pathname + "?tag=a&tag=b");
});

test("search handles German spelling, metadata, active SKUs, and filters before pagination", async () => {
  for (const term of ["KOPFHÖRER", "kopfhörer", "Kopfhoerer", "kopfhörer"]) {
    assert.deepEqual(slugs((await catalogService.searchProducts(term)).items), ["bluetooth-kopfhoerer"]);
  }
  assert.deepEqual(slugs((await catalogService.searchProducts("  GÜRTEL   Metallschliesse ")).items), [belt.slug]);
  assert.deepEqual(slugs((await catalogService.searchProducts("schwarzer tinte")).items), ["kugelschreiber-set"]);
  assert.deepEqual(slugs((await catalogService.searchProducts("SAJ-0101")).items), ["keramik-tasse"]);
  assert.equal((await catalogService.searchProducts("SAJ-0104")).totalItems, 0);
  assert.ok((await catalogService.searchProducts("Geschenke")).totalItems > 0);
  assert.equal((await catalogService.searchProducts("   ")).totalItems, 24);
  assert.equal((await catalogService.searchProducts("Stadt", { categorySlug: "reise-freizeit", pageSize: 1 })).totalItems, 1);
  assert.equal((await catalogService.searchProducts("Stadt", { categorySlug: "buero-schreibwaren" })).totalItems, 0);
});

test("normalizes bounded URL search queries", () => {
  const state = normalizeCatalogueQuery({ q: "  Gürtel   ", tag: "campaign" }, []);
  assert.equal(state.canonical.q, "Gürtel");
  assert.equal(state.needsRedirect, true);
  assert.equal(normalizeCatalogueQuery(state.canonical, []).needsRedirect, false);
  const repeated = normalizeCatalogueQuery({ q: ["one", "two"] }, []);
  assert.equal(repeated.canonical.q, undefined);
  assert.equal(repeated.needsRedirect, true);
  const long = normalizeCatalogueQuery({ q: "x".repeat(200) }, []);
  assert.equal(long.canonical.q, "x".repeat(128));
  assert.equal(long.needsRedirect, true);
});

test("price filters require one active variant inside both inclusive bounds", async () => {
  const service = createMockCatalogService(mockCategories, [mug]);
  assert.equal((await service.getProducts({ minPriceCents: 1300, maxPriceCents: 1380 })).totalItems, 0);
  assert.equal((await service.getProducts({ maxPriceCents: 1000 })).totalItems, 0);
  assert.equal((await service.getProducts({ minPriceCents: 1490, maxPriceCents: 1490 })).totalItems, 1);
  assert.equal((await service.getProducts({ minPriceCents: 1490, availability: "out-of-stock" })).totalItems, 0);
  await assert.rejects(service.getProducts({ minPriceCents: 12.5 }), RangeError);
  await assert.rejects(service.getProducts({ maxPriceCents: Number.MAX_SAFE_INTEGER + 1 }), RangeError);
  await assert.rejects(service.getProducts({ minPriceCents: -1 }), RangeError);
  await assert.rejects(service.getProducts({ minPriceCents: 1500, maxPriceCents: 1499 }), RangeError);

  for (const [availability, count] of [["in-stock", 15], ["low-stock", 4], ["out-of-stock", 5], ["unavailable", 0]] as const) {
    assert.equal((await catalogService.getProducts({ availability })).totalItems, count);
  }
});

test("combines category OR with stock and inclusive price AND before sorting and pagination", async () => {
  const selected = ["haushalt-wohnen", "geschenke", "haushalt-wohnen"];
  const onlyHousehold = await catalogService.getProducts({ categorySlugs: ["haushalt-wohnen"] });
  assert.equal(onlyHousehold.totalItems, 8);
  const union = await catalogService.getProducts({ categorySlugs: selected });
  assert.equal(union.totalItems, 11);
  assertUnique(slugs(union.items));
  assert.ok(union.items.some(({ slug }) => slug === "schluesselanhaenger"));

  const query = { categorySlugs: selected, minPriceCents: 1190, maxPriceCents: 1990, inStockOnly: true, sort: "price-asc", pageSize: 2 } as const;
  const first = await catalogService.getProducts(query);
  const second = await catalogService.getProducts({ ...query, page: 2 });
  assert.deepEqual(slugs(first.items), ["duftkerze", "keramik-tasse"]);
  assert.deepEqual(slugs(second.items), ["premium-notizbuch", "aufbewahrungskorb"]);
  assert.equal(first.totalItems, 6);
  assert.equal(second.totalPages, 3);
  assert.equal(getProductAvailability(first.items[0]), "low-stock");
  assert.ok([...first.items, ...second.items].every((product) => getProductAvailability(product) !== "out-of-stock"));

  const gifts = await catalogService.getProductsByCategory("geschenke", { ...query, categorySlugs: ["haushalt-wohnen"] });
  assert.deepEqual(slugs(gifts.items), ["duftkerze", "keramik-tasse"]);
  assert.equal(gifts.totalItems, 2);
  assert.equal((await catalogService.getProductsByCategory("geschenke", { categorySlugs: ["reise-freizeit"] })).totalItems, 0);
  assert.equal((await catalogService.getProducts({ maxPriceCents: 690, inStockOnly: true })).totalItems, 0);
  const minimumOnly = await catalogService.getProducts({ minPriceCents: 3490, sort: "price-asc" });
  assert.deepEqual(slugs(minimumOnly.items), ["city-rucksack", "bluetooth-kopfhoerer"]);
});

test("all sort orders are deterministic and unavailable prices sort last", async () => {
  const original = JSON.stringify(mockProducts);
  const nameComparator = new Intl.Collator(storeConfig.locale, { sensitivity: "base" }).compare;
  for (const sort of ["name-asc", "name-desc", "price-asc", "price-desc"] as const) {
    const { items } = await catalogService.getProducts({ sort, pageSize: 24 });
    const descending = sort.endsWith("desc");
    for (let i = 1; i < items.length; i++) {
      const [previous, current] = [items[i - 1], items[i]];
      const result = sort.startsWith("name") ? nameComparator(previous.name, current.name) :
        (getMinimumVariantPrice(previous) ?? 0) - (getMinimumVariantPrice(current) ?? 0);
      if (result === 0) assert.ok(previous.slug < current.slug);
      else assert.ok(descending ? result > 0 : result < 0);
    }
  }
  assert.equal(JSON.stringify(mockProducts), original);

  const basket = fixture("aufbewahrungskorb");
  const service = createMockCatalogService(mockCategories, [
    { ...mug, createdAt: "2026-02-18T12:00:00+02:00" },
    { ...basket, createdAt: "2026-02-18T10:00:00Z" },
    { ...belt, createdAt: "2026-02-18T11:00:00Z", variants: [] },
  ]);
  assert.deepEqual(slugs((await service.getNewestProducts()).items), [belt.slug, basket.slug, mug.slug]);
  assert.deepEqual(slugs((await service.getProducts({ sort: "price-asc" })).items), [mug.slug, basket.slug, belt.slug]);
  assert.deepEqual(slugs((await service.getProducts({ sort: "price-desc" })).items), [basket.slug, mug.slug, belt.slug]);
});

test("featured and newest queries compose with filtering and paginate sorted results", async () => {
  const { items, ...metadata } = await catalogService.getProducts();
  assert.deepEqual(metadata, { page: 1, pageSize: 12, totalItems: 24, totalPages: 2 });
  assert.equal(items[0].slug, "schluesselanhaenger");
  assert.deepEqual(slugs((await catalogService.getNewestProducts({ page: 2, pageSize: 2 })).items), [
    "duftkerze", "geschenkbox",
  ]);
  const { items: featured, ...featuredMetadata } = await catalogService.getFeaturedProducts({
    categorySlug: "geschenke", sort: "price-asc", page: 2, pageSize: 1,
  });
  assert.deepEqual(featuredMetadata, { page: 2, pageSize: 1, totalItems: 3, totalPages: 3 });
  assert.deepEqual(slugs(featured), [mug.slug]);
  assert.deepEqual(await catalogService.getProducts({ page: 3 }), {
    items: [], page: 3, pageSize: 12, totalItems: 24, totalPages: 2,
  });
  assert.deepEqual(await catalogService.getProducts({ search: "no match" }), {
    items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0,
  });
  await assert.rejects(catalogService.getProducts({ page: 0 }), RangeError);
  await assert.rejects(catalogService.getProducts({ pageSize: 1.5 }), RangeError);
});
