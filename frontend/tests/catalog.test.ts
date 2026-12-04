import assert from "node:assert/strict";
import { test } from "node:test";
import { storeConfig } from "../src/config/store";
import { mockCategories } from "../src/data/mock-categories";
import { mockProducts } from "../src/data/mock-products";
import { cataloguePageHref, parseCataloguePage } from "../src/lib/catalogue-pagination";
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

function assertUnique(values: readonly string[]) {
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
    assert.deepEqual(product.images, []);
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

test("search handles German spelling, case, descriptions, and filters before pagination", async () => {
  for (const term of ["KOPFHÖRER", "kopfhörer", "Kopfhoerer", "kopfhörer"]) {
    assert.deepEqual(slugs((await catalogService.searchProducts(term)).items), ["bluetooth-kopfhoerer"]);
  }
  assert.deepEqual(slugs((await catalogService.searchProducts("  GÜRTEL   Metallschliesse ")).items), [belt.slug]);
  assert.deepEqual(slugs((await catalogService.searchProducts("schwarzer tinte")).items), ["kugelschreiber-set"]);
  assert.equal((await catalogService.searchProducts("   ")).totalItems, 24);
  assert.equal((await catalogService.searchProducts("Stadt", { categorySlug: "reise-freizeit", pageSize: 1 })).totalItems, 1);
  assert.equal((await catalogService.searchProducts("Stadt", { categorySlug: "buero-schreibwaren" })).totalItems, 0);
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
