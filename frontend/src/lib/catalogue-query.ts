import type { CatalogQuery, CatalogSort } from "../services/catalog.service";
import { maxSearchLength, normalizeSearchInput } from "./search";
import { parseCataloguePage, type CatalogueSearchParams } from "./catalogue-pagination";

export const catalogueSortLabels: Readonly<Record<CatalogSort, string>> = {
  newest: "Neueste zuerst",
  "price-asc": "Preis aufsteigend",
  "price-desc": "Preis absteigend",
  "name-asc": "Name A–Z",
  "name-desc": "Name Z–A",
};

const filterKeys = ["category", "minPrice", "maxPrice", "inStock"] as const;
const knownKeys = [...filterKeys, "sort", "q"];
const catalogueKeys = new Set([...knownKeys, "page"]);
const reservedQueryKeys = new Set([...Object.getOwnPropertyNames(Object.prototype), "prototype"]);

export function isReservedCatalogueQueryKey(key: string): boolean {
  return reservedQueryKeys.has(key);
}

export const cataloguePassthroughLimits = {
  pairs: 32,
  keyLength: 128,
  valueLength: 512,
  encodedBytes: 4096,
} as const;

export function omitCatalogueParams(query: CatalogueSearchParams, keys: readonly string[]): CatalogueSearchParams {
  return Object.fromEntries(Object.entries(query).filter(([key]) => !keys.includes(key)));
}

export function resetCatalogueFilters(query: CatalogueSearchParams): CatalogueSearchParams {
  return omitCatalogueParams(query, filterKeys);
}

function asValues(value: CatalogueSearchParams[string]): string[] {
  return typeof value === "string" ? [value] : value ?? [];
}

function validateValues(values: readonly unknown[]): string[] | undefined {
  const items: string[] = [];
  for (let index = 0; index < values.length; index++) {
    const item: unknown = Object.getOwnPropertyDescriptor(values, index)?.value;
    if (typeof item !== "string") return undefined;
    items.push(item);
  }
  return items;
}

function limitPassthrough(query: CatalogueSearchParams) {
  const kept = new Map<string, string[]>();
  let pairs = 0;
  let bytes = 0;
  let discarded = false;
  for (const [key, value] of Object.entries(query)) {
    if (catalogueKeys.has(key)) continue;
    for (const item of asValues(value)) {
      if (pairs >= cataloguePassthroughLimits.pairs ||
        key.length > cataloguePassthroughLimits.keyLength ||
        item.length > cataloguePassthroughLimits.valueLength) {
        discarded = true;
        continue;
      }
      // URLSearchParams serializes to ASCII, so its string length is the byte count.
      const size = new URLSearchParams([[key, item]]).toString().length + (pairs > 0 ? 1 : 0);
      if (bytes + size > cataloguePassthroughLimits.encodedBytes) {
        discarded = true;
        continue;
      }
      const values = kept.get(key);
      if (values) values.push(item);
      else kept.set(key, [item]);
      pairs++;
      bytes += size;
    }
  }
  return { params: Object.fromEntries(kept), discarded };
}

export function parseEuroCents(value: CatalogueSearchParams[string]): number | null | undefined {
  if (value === undefined || (typeof value === "string" && !value.trim())) return undefined;
  if (typeof value !== "string") return null;

  const parts = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value.trim());
  if (!parts) return null;
  const cents = Number(parts[1] + (parts[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatPriceParam(cents: number): string {
  const digits = String(cents).padStart(3, "0");
  const fraction = digits.slice(-2).replace(/0+$/, "");
  return fraction ? `${digits.slice(0, -2)}.${fraction}` : digits.slice(0, -2);
}

export function normalizeCatalogueQuery(input: unknown, availableSlugs: readonly string[]) {
  const validated = new Map<string, CatalogueSearchParams[string]>();
  let rejected = false;
  if (input !== null && typeof input === "object") {
    const properties = Object.getOwnPropertyDescriptors(input);
    for (const [key, property] of Object.entries(properties)) {
      if (!property.enumerable) continue;
      const value: unknown = property.value;
      if (isReservedCatalogueQueryKey(key) || !Object.hasOwn(property, "value")) {
        rejected = true;
      } else if (typeof value === "string") {
        validated.set(key, value);
      } else if (Array.isArray(value)) {
        const items = validateValues(value);
        if (items) {
          validated.set(key, items);
        } else {
          rejected = true;
        }
      } else if (value !== undefined) {
        rejected = true;
      }
    }
  }
  const query: CatalogueSearchParams = Object.fromEntries(validated);
  const categorySlugs = [...new Set(asValues(query.category))].filter((slug) => availableSlugs.includes(slug));
  const min = parseEuroCents(query.minPrice);
  const max = parseEuroCents(query.maxPrice);
  const reversed = min != null && max != null && min > max;
  const minPriceCents = reversed ? undefined : min ?? undefined;
  const maxPriceCents = reversed ? undefined : max ?? undefined;
  const inStockOnly = query.inStock === "true";
  const rawSearch = asValues(query.q);
  const search = rawSearch.length === 1 ? normalizeSearchInput(rawSearch[0]) : "";
  const searchInvalid = rawSearch.length > 1 || (rawSearch.length === 1 && rawSearch[0].length > maxSearchLength);
  const sort = typeof query.sort === "string" && Object.hasOwn(catalogueSortLabels, query.sort)
    ? query.sort as CatalogSort
    : "newest";

  const { params, discarded } = limitPassthrough(query);
  const canonical: CatalogueSearchParams = {
    ...params,
    page: query.page,
    category: categorySlugs.length ? categorySlugs : undefined,
    minPrice: minPriceCents === undefined ? undefined : formatPriceParam(minPriceCents),
    maxPrice: maxPriceCents === undefined ? undefined : formatPriceParam(maxPriceCents),
    inStock: inStockOnly ? "true" : undefined,
    q: search || undefined,
    sort: sort === "newest" ? undefined : sort,
  };
  const needsRedirect = rejected || discarded || searchInvalid || knownKeys.some((key) => {
    const input = asValues(query[key]);
    const output = asValues(canonical[key]);
    return input.length !== output.length || input.some((value, index) => value !== output[index]);
  });

  return {
    categorySlugs,
    minPriceCents,
    maxPriceCents,
    inStockOnly,
    sort,
    canonical,
    needsRedirect,
    priceErrors: { min: min === null || reversed, max: max === null || reversed, reversed },
  };
}

export function prepareCatalogueListingQuery(input: unknown, availableSlugs: readonly string[], categorySlug?: string) {
  const normalized = normalizeCatalogueQuery(input, availableSlugs);
  const requestedPage = parseCataloguePage(normalized.canonical.page);
  const { categorySlugs, minPriceCents, maxPriceCents, inStockOnly, sort } = normalized;
  const search = typeof normalized.canonical.q === "string" ? normalized.canonical.q : undefined;
  const productQuery = {
    categorySlug, categorySlugs, minPriceCents, maxPriceCents, inStockOnly, sort, search, page: requestedPage ?? 1,
  } satisfies CatalogQuery;
  return {
    ...normalized,
    productQuery,
    needsRedirect: normalized.needsRedirect || requestedPage === null || normalized.canonical.page === "1",
  };
}

export function validCataloguePage(page: number, totalPages: number): number {
  return page <= Math.max(1, totalPages) ? page : 1;
}
