import "server-only";

import { storeConfig } from "../config/store";
import { normalizeSearch, normalizeSearchInput } from "../lib/search";
import { mockCategories } from "../data/mock-categories";
import { mockProducts } from "../data/mock-products";
import { getActiveVariants, getMinimumVariantPrice, getProductAvailability } from "../lib/product-utils";
import type { Category, CategoryId } from "../types/category";
import type { InventoryAvailability, Product } from "../types/product";

export type CatalogSort = "name-asc" | "name-desc" | "price-asc" | "price-desc" | "newest";

export interface CatalogQuery {
  readonly featuredOnly?: boolean;
  /** Mandatory direct membership, typically set by the category route. */
  readonly categorySlug?: string;
  /** Additional direct memberships. An item may match any selected visible category. */
  readonly categorySlugs?: readonly string[];
  readonly search?: string;
  /** Inclusive bounds. One active variant must satisfy both, regardless of its stock. */
  readonly minPriceCents?: number;
  readonly maxPriceCents?: number;
  readonly availability?: InventoryAvailability;
  readonly inStockOnly?: boolean;
  /** Both price sort directions use the lowest active variant price. Unpriced products sort last. */
  readonly sort?: CatalogSort;
  /** Pages are one-based. Defaults to page 1 with 12 items per page. */
  readonly page?: number;
  readonly pageSize?: number;
}

export interface CatalogPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface CatalogService {
  getCategories(): Promise<readonly Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  getCategoryProductCounts(categoryIds: readonly CategoryId[]): Promise<ReadonlyMap<CategoryId, number>>;
  getProducts(query?: CatalogQuery): Promise<CatalogPage<Product>>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getProductsByCategory(slug: string, query?: Omit<CatalogQuery, "categorySlug">): Promise<CatalogPage<Product>>;
  getFeaturedProducts(query?: CatalogQuery): Promise<CatalogPage<Product>>;
  getNewestProducts(query?: Omit<CatalogQuery, "sort">): Promise<CatalogPage<Product>>;
  searchProducts(search: string, query?: Omit<CatalogQuery, "search">): Promise<CatalogPage<Product>>;
}

const nameCollator = new Intl.Collator(storeConfig.locale, { sensitivity: "base" });
const defaultPageSize = 12;

function compareSlugs(a: { slug: string }, b: { slug: string }): number {
  if (a.slug === b.slug) return 0;
  return a.slug < b.slug ? -1 : 1;
}

function comparePrices(a: Product, b: Product, direction: 1 | -1): number {
  const aPrice = getMinimumVariantPrice(a);
  const bPrice = getMinimumVariantPrice(b);
  if (aPrice === bPrice) return 0;
  if (aPrice === null) return 1;
  if (bPrice === null) return -1;
  return direction * (aPrice - bPrice);
}

const productComparators: Record<CatalogSort, (a: Product, b: Product) => number> = {
  "name-asc": (a, b) => nameCollator.compare(a.name, b.name),
  "name-desc": (a, b) => nameCollator.compare(b.name, a.name),
  "price-asc": (a, b) => comparePrices(a, b, 1),
  "price-desc": (a, b) => comparePrices(a, b, -1),
  newest: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
};

function isPriceBound(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/** Local implementation of the server-side contract. The fixtures can be replaced by a REST adapter. */
export function createMockCatalogService(
  categories: readonly Category[] = mockCategories,
  products: readonly Product[] = mockProducts,
): CatalogService {
  const categoriesById = new Map<CategoryId, Category | null>();
  const slugCounts = new Map<string, number>();
  for (const category of categories) {
    categoriesById.set(category.id, categoriesById.has(category.id) ? null : category);
    slugCounts.set(category.slug, (slugCounts.get(category.slug) ?? 0) + 1);
  }

  function isVisible(category: Category): boolean {
    const visited = new Set<CategoryId>();
    let current: Category | null | undefined = category;
    while (current) {
      if (!current.isActive || categoriesById.get(current.id) !== current ||
        slugCounts.get(current.slug) !== 1 || visited.has(current.id)) return false;
      if (current.parentCategoryId === undefined) return true;

      visited.add(current.id);
      current = categoriesById.get(current.parentCategoryId);
    }
    return false;
  }

  const activeCategories = categories.filter(isVisible)
    .sort((a, b) => a.displayOrder - b.displayOrder || compareSlugs(a, b));
  const visibleBySlug = new Map(activeCategories.map((category) => [category.slug, category]));
  const visibleIds = new Set(activeCategories.map(({ id }) => id));
  const categoryNamesById = new Map(activeCategories.map(({ id, name }) => [id, name]));
  const publishedProducts = products.filter((product) => product.status === "published");

  function findCategory(slug: string): Category | null {
    return visibleBySlug.get(slug) ?? null;
  }

  function queryProducts(query: CatalogQuery, featuredOnly = false): CatalogPage<Product> {
    const {
      categorySlug,
      categorySlugs = [],
      search = "",
      minPriceCents,
      maxPriceCents,
      availability,
      inStockOnly,
      sort = "newest",
      page = 1,
      pageSize = defaultPageSize,
    } = query;

    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1) {
      throw new RangeError("Page and page size must be positive safe integers.");
    }
    if (
      (minPriceCents !== undefined && !isPriceBound(minPriceCents)) ||
      (maxPriceCents !== undefined && !isPriceBound(maxPriceCents)) ||
      (minPriceCents !== undefined && maxPriceCents !== undefined && minPriceCents > maxPriceCents)
    ) {
      throw new RangeError("Price bounds must be ordered, nonnegative safe integers in cents.");
    }

    const category = categorySlug === undefined ? null : findCategory(categorySlug);
    const selectedIds = new Set(categorySlugs.map((slug) => findCategory(slug)?.id));
    const searchTerms = normalizeSearch(normalizeSearchInput(search)).split(" ").filter(Boolean);
    function searchScore(product: Product): number {
      if (!searchTerms.length) return 0;
      const fields = [
        [product.name, 100],
        [product.shortDescription, 30],
        [product.description, 10],
        [product.categoryIds.map((id) => categoryNamesById.get(id) ?? "").join(" "), 60],
        [product.attributes.flatMap(({ name, value }) => [name, value]).join(" "), 50],
        [getActiveVariants(product).flatMap((variant) => [variant.sku, ...Object.values(variant.selectedOptions)]).join(" "), 80],
        [product.options.flatMap(({ name, values }) => [name, ...values.map(({ label }) => label)]).join(" "), 40],
      ] as const;
      return searchTerms.reduce((score, term) => score + fields.reduce((total, [field, weight]) =>
        normalizeSearch(field).includes(term) ? total + weight : total, 0), 0);
    }
    const matches = publishedProducts.filter((product) => {
      if (featuredOnly && !product.isFeatured) return false;
      if (categorySlug !== undefined && (!category || !product.categoryIds.includes(category.id))) return false;
      if (selectedIds.size && !product.categoryIds.some((id) => selectedIds.has(id))) return false;
      if (searchTerms.length > 0) {
        const searchableText = normalizeSearch([
          product.name, product.shortDescription, product.description,
          product.categoryIds.map((id) => categoryNamesById.get(id) ?? "").join(" "),
          product.attributes.flatMap(({ name, value }) => [name, value]).join(" "),
          getActiveVariants(product).flatMap((variant) => [variant.sku, ...Object.values(variant.selectedOptions)]).join(" "),
          product.options.flatMap(({ name, values }) => [name, ...values.map(({ label }) => label)]).join(" "),
        ].join(" "));
        if (!searchTerms.every((term) => searchableText.includes(term))) return false;
      }
      if ((minPriceCents !== undefined || maxPriceCents !== undefined) &&
        !getActiveVariants(product).some(({ priceCents }) =>
          (minPriceCents === undefined || priceCents >= minPriceCents) &&
          (maxPriceCents === undefined || priceCents <= maxPriceCents)
        )) return false;
      if (availability !== undefined || inStockOnly) {
        const stock = getProductAvailability(product);
        if (availability !== undefined && stock !== availability) return false;
        if (inStockOnly && stock !== "in-stock" && stock !== "low-stock") return false;
      }
      return true;
    });

    const compare = productComparators[sort];
    matches.sort((a, b) => searchScore(b) - searchScore(a) || compare(a, b) || compareSlugs(a, b));
    const totalItems = matches.length;
    const totalPages = Math.ceil(totalItems / pageSize);
    const start = (page - 1) * pageSize;
    return {
      items: page <= totalPages ? matches.slice(start, start + pageSize) : [],
      page,
      pageSize,
      totalItems,
      totalPages,
    };
  }

  return {
    async getCategories() {
      return [...activeCategories];
    },
    async getCategoryBySlug(slug) {
      return findCategory(slug);
    },
    async getCategoryProductCounts(categoryIds) {
      const counts = new Map(categoryIds.filter((id) => visibleIds.has(id)).map((id) => [id, 0]));
      for (const product of publishedProducts) {
        for (const id of new Set(product.categoryIds)) {
          const count = counts.get(id);
          if (count !== undefined) counts.set(id, count + 1);
        }
      }
      return counts;
    },
    async getProducts(query = {}) {
      return queryProducts(query);
    },
    async getProductBySlug(slug) {
      return publishedProducts.find((product) => product.slug === slug) ?? null;
    },
    async getProductsByCategory(slug, query = {}) {
      return queryProducts({ ...query, categorySlug: slug });
    },
    async getFeaturedProducts(query = {}) {
      return queryProducts(query, true);
    },
    async getNewestProducts(query = {}) {
      return queryProducts({ ...query, sort: "newest" });
    },
    async searchProducts(search, query = {}) {
      return queryProducts({ ...query, search });
    },
  };
}

/** Explicit server-side REST adapter. A configured API is authoritative; fetch failures are surfaced. */
export function createApiCatalogService(baseUrl: string, cachePublic = true): CatalogService {
  const root = baseUrl.replace(/\/$/, "");
  async function request<T>(path: string): Promise<T> {
    const response = await fetch(`${root}${path}`, cachePublic
      ? { cache: "force-cache", next: { revalidate: 60 } }
      : { cache: "no-store" });
    if (!response.ok) throw new Error(`Catalogue API request failed (${response.status}).`);
    return response.json() as Promise<T>;
  }
  async function requestOptional<T>(path: string): Promise<T | null> {
    const response = await fetch(`${root}${path}`, { cache: "force-cache", next: { revalidate: 60 } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Catalogue API request failed (${response.status}).`);
    return response.json() as Promise<T>;
  }
  function queryString(query: CatalogQuery = {}): string {
    const params = new URLSearchParams();
    if (query.search) params.set("q", query.search);
    if (query.categorySlug) params.set("category", query.categorySlug);
    for (const slug of query.categorySlugs ?? []) params.append("category", slug);
    if (query.minPriceCents !== undefined) params.set("minPriceCents", String(query.minPriceCents));
    if (query.maxPriceCents !== undefined) params.set("maxPriceCents", String(query.maxPriceCents));
    if (query.availability) params.set("availability", query.availability);
    if (query.inStockOnly) params.set("inStockOnly", "true");
    if (query.sort) params.set("sort", query.sort);
    if (query.featuredOnly) params.set("featuredOnly", "true");
    if (query.page !== undefined) params.set("page", String(query.page));
    if (query.pageSize !== undefined) params.set("pageSize", String(Math.min(query.pageSize, 100)));
    return params.toString() ? `?${params}` : "";
  }
  async function getAllProducts(query: CatalogQuery): Promise<CatalogPage<Product>> {
    const pageSize = 100;
    const first = await request<CatalogPage<Product>>(`/products${queryString({ ...query, page: 1, pageSize })}`);
    const pages = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
      request<CatalogPage<Product>>(`/products${queryString({ ...query, page: index + 2, pageSize })}`)));
    return { ...first, items: [first, ...pages].flatMap((page) => page.items), page: 1, pageSize: first.totalItems };
  }
  return {
    getCategories: () => request<readonly Category[]>("/categories"),
    async getCategoryBySlug(slug) { return (await request<readonly Category[]>("/categories")).find((category) => category.slug === slug) ?? null; },
    async getCategoryProductCounts(ids) {
      const products = (await getAllProducts({})).items;
      return new Map(ids.map((id) => [id, products.filter((product) => product.categoryIds.includes(id)).length]));
    },
    getProducts: (query = {}) => (query.pageSize !== undefined && query.pageSize > 100 ? getAllProducts(query) : request<CatalogPage<Product>>(`/products${queryString(query)}`)),
    async getProductBySlug(slug) { return requestOptional<Product>(`/products/${encodeURIComponent(slug)}`); },
    getProductsByCategory: (slug, query = {}) => request<CatalogPage<Product>>(`/products${queryString({ ...query, categorySlug: slug })}`),
    getFeaturedProducts: (query = {}) => request<CatalogPage<Product>>(`/products${queryString({ ...query, featuredOnly: true })}`),
    getNewestProducts: (query = {}) => request<CatalogPage<Product>>(`/products${queryString({ ...query, sort: "newest" })}`),
    searchProducts: (search, query = {}) => request<CatalogPage<Product>>(`/products${queryString({ ...query, search })}`),
  };
}

const catalogueApiUrl = process.env.SAJED_CATALOGUE_API_URL?.trim();
export const catalogService: CatalogService = catalogueApiUrl
  ? createApiCatalogService(catalogueApiUrl)
  : createMockCatalogService();
