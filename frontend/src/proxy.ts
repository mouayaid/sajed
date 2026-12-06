import { NextResponse, type NextRequest } from "next/server";
import { cataloguePageHref } from "./lib/catalogue-pagination";
import { isReservedCatalogueQueryKey, prepareCatalogueListingQuery, validCataloguePage } from "./lib/catalogue-query";
import { catalogService } from "./services/catalog.service";

export async function proxy(request: NextRequest) {
  // Inspect the original URL before App Router searchParams is built as an object.
  const url = new URL(request.url);
  const entries = new Map<string, string[]>();
  // Keep the framework's key separate so Next.js can validate it on internal requests.
  const rscKeys = url.searchParams.getAll("_rsc");
  const rscKey = request.headers.get("rsc") === "1" ? rscKeys[0] : undefined;
  let needsCleanup = rscKeys.length > 0 &&
    (rscKey === undefined || rscKeys.length > 1 || !/(?:^\?|&)_rsc(?:=|&|$)/.test(url.search));
  for (const [key, value] of url.searchParams) {
    if (key === "_rsc") continue;
    if (isReservedCatalogueQueryKey(key)) {
      needsCleanup = true;
      continue;
    }
    const values = entries.get(key);
    if (values) values.push(value);
    else entries.set(key, [value]);
  }

  if (!needsCleanup && !entries.size) return NextResponse.next();
  let categorySlug: string | undefined;
  if (url.pathname.startsWith("/kategorien/")) {
    try {
      categorySlug = decodeURIComponent(url.pathname.slice("/kategorien/".length));
    } catch {
      return NextResponse.next();
    }
  }
  const availableSlugs = !categorySlug && entries.has("category")
    ? (await catalogService.getCategories()).map(({ slug }) => slug)
    : [];
  const input = Object.fromEntries([...entries].map(([key, values]) => [key, values.length === 1 ? values[0] : values]));
  const { canonical, needsRedirect, productQuery } = prepareCatalogueListingQuery(input, availableSlugs, categorySlug);
  const { page } = productQuery;
  const validPage = page > 1 ? validCataloguePage(page, (await catalogService.getProducts(productQuery)).totalPages) : page;
  if (needsCleanup || needsRedirect || page !== validPage) {
    // Redirect before React starts writing HTML, including when scripts are disabled.
    const destination = new URL(cataloguePageHref(url.pathname, canonical, validPage), url);
    if (rscKey !== undefined) destination.searchParams.set("_rsc", rscKey);
    if (destination.href !== url.href) return NextResponse.redirect(destination);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/produkte", "/kategorien/:slug"],
};
