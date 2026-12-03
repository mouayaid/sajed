import "server-only";

import { storeConfig } from "../config/store";
import { mockCategories } from "../data/mock-categories";
import { mockProducts } from "../data/mock-products";
import { getActiveVariants, getMinimumVariantPrice, getProductAvailability } from "../lib/product-utils";
import type { Category } from "../types/category";
import type { InventoryAvailability, Product } from "../types/product";

export type CatalogSort = "name-asc" | "name-desc" | "price-asc" | "price-desc" | "newest";

export interface CatalogQuery {
  readonly categorySlug?: string;
  readonly search?: string;
  /** Inclusive bounds. One active variant must satisfy both, regardless of its stock. */
  readonly minPriceCents?: number;
  readonly maxPriceCents?: number;
  readonly availability?: InventoryAvailability;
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
  getProducts(query?: CatalogQuery): Promise<CatalogPage<Product>>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getProductsByCategory(slug: string, query?: Omit<CatalogQuery, "categorySlug">): Promise<CatalogPage<Product>>;
  getFeaturedProducts(query?: CatalogQuery): Promise<CatalogPage<Product>>;
  getNewestProducts(query?: Omit<CatalogQuery, "sort">): Promise<CatalogPage<Product>>;
  searchProducts(search: string, query?: Omit<CatalogQuery, "search">): Promise<CatalogPage<Product>>;
}

const nameCollator = new Intl.Collator(storeConfig.locale, { sensitivity: "base" });
const defaultPageSize = 12;

function normalizeSearch(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase(storeConfig.locale)
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss");
}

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
  const activeCategories = categories.filter((category) => category.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder || compareSlugs(a, b));
  const publishedProducts = products.filter((product) => product.status === "published");

  function findCategory(slug: string): Category | null {
    return activeCategories.find((category) => category.slug === slug) ?? null;
  }

  function queryProducts(query: CatalogQuery, featuredOnly = false): CatalogPage<Product> {
    const {
      categorySlug,
      search = "",
      minPriceCents,
      maxPriceCents,
      availability,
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
    const searchTerms = normalizeSearch(search).trim().split(/\s+/).filter(Boolean);
    const matches = publishedProducts.filter((product) => {
      if (featuredOnly && !product.isFeatured) return false;
      if (categorySlug !== undefined && (!category || !product.categoryIds.includes(category.id))) return false;
      if (availability !== undefined && getProductAvailability(product) !== availability) return false;
      if (searchTerms.length > 0) {
        const searchableText = normalizeSearch(`${product.name} ${product.shortDescription} ${product.description}`);
        if (!searchTerms.every((term) => searchableText.includes(term))) return false;
      }
      if (minPriceCents === undefined && maxPriceCents === undefined) return true;
      return getActiveVariants(product).some(({ priceCents }) =>
        (minPriceCents === undefined || priceCents >= minPriceCents) &&
        (maxPriceCents === undefined || priceCents <= maxPriceCents)
      );
    });

    const compare = productComparators[sort];
    matches.sort((a, b) => compare(a, b) || compareSlugs(a, b));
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

export const catalogService: CatalogService = createMockCatalogService();
