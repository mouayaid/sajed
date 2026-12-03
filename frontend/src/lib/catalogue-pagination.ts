import { storefrontRoutes } from "../config/navigation";

export type CatalogueSearchParams = Readonly<Record<string, string | string[] | undefined>>;

export function parseCataloguePage(value: CatalogueSearchParams["page"]): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) return null;

  const page = Number(value);
  return Number.isSafeInteger(page) && String(page) === value ? page : null;
}

export function cataloguePageHref(searchParams: CatalogueSearchParams, page: number): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || value === undefined) continue;
    for (const item of typeof value === "string" ? [value] : value) {
      params.append(key, item);
    }
  }

  if (page > 1) params.set("page", String(page));
  return params.size ? `${storefrontRoutes.products.href}?${params}` : storefrontRoutes.products.href;
}
