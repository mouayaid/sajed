import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProductGrid } from "@/components/products/product-grid";
import { cataloguePageHref, type CatalogueSearchParams } from "@/lib/catalogue-pagination";
import { omitCatalogueParams, prepareCatalogueListingQuery, resetCatalogueFilters, validCataloguePage } from "@/lib/catalogue-query";
import { formatCurrency, formatProductCount } from "@/lib/format";
import { catalogService } from "@/services/catalog.service";
import type { Category } from "@/types/category";
import { CatalogueAppliedFilters, CatalogueFilterDrawer, CatalogueFilterSidebar, CatalogueSortControl, type CatalogueFilterChip } from "./catalogue-controls";
import { CataloguePagination } from "./catalogue-pagination";

export async function CatalogueListing({ pathname, searchParams, categorySlug, categories, emptyState }: {
  pathname: string;
  searchParams: Promise<CatalogueSearchParams>;
  categorySlug?: string;
  categories?: readonly Category[];
  emptyState?: ReactNode;
}) {
  const categoryLabels = categories ?? await catalogService.getCategories();
  const categoryOptions = categorySlug === undefined ? categoryLabels.map(({ slug, name }) => ({ slug, name })) : [];
  const { categorySlugs, minPriceCents, maxPriceCents, inStockOnly, sort, canonical, needsRedirect, productQuery } =
    prepareCatalogueListingQuery(await searchParams, categoryOptions.map(({ slug }) => slug), categorySlug);
  const search = typeof canonical.q === "string" ? canonical.q : undefined;
  const listing = await catalogService.getProducts(productQuery);

  const validPage = validCataloguePage(productQuery.page, listing.totalPages);
  if (needsRedirect || productQuery.page !== validPage) {
    redirect(cataloguePageHref(pathname, canonical, validPage));
  }

  const controls = {
    pathname, query: canonical, categories: categoryOptions, categorySlugs, minPriceCents, maxPriceCents, inStockOnly,
  };
  const chips: CatalogueFilterChip[] = categoryOptions
    .filter(({ slug }) => categorySlugs.includes(slug))
    .map(({ name, slug }) => ({
      id: `category:${slug}`,
      label: name,
      href: cataloguePageHref(pathname, { ...canonical, category: categorySlugs.filter((selected) => selected !== slug) }, 1),
    }));
  for (const [key, label, cents] of [
    ["minPrice", "Ab", minPriceCents],
    ["maxPrice", "Bis", maxPriceCents],
  ] as const) {
    if (cents !== undefined) {
      chips.push({ id: key, label: `${label} ${formatCurrency(cents)}`, href: cataloguePageHref(pathname, omitCatalogueParams(canonical, [key]), 1) });
    }
  }
  if (inStockOnly) {
    chips.push({ id: "inStock", label: "Nur auf Lager", href: cataloguePageHref(pathname, omitCatalogueParams(canonical, ["inStock"]), 1) });
  }
  const resetHref = cataloguePageHref(pathname, resetCatalogueFilters(canonical), 1);

  return (
    <div className="mt-5 grid min-w-0 gap-6 border-t border-border pt-4 sm:mt-7 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[15.5rem_minmax(0,1fr)]">
      <CatalogueFilterSidebar {...controls} />
      <section aria-label="Produktergebnisse" className="@container min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3 sm:pb-4">
          <div className="space-y-1">
            {search && <p className="text-sm text-muted-foreground">Suchergebnisse für „{search}“</p>}
            <p role="status" aria-atomic="true" className="text-sm font-medium text-primary">{formatProductCount(listing.totalItems)}</p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <CatalogueFilterDrawer {...controls} activeCount={chips.length} />
            <CatalogueSortControl pathname={pathname} query={canonical} sort={sort} />
          </div>
        </div>
        <CatalogueAppliedFilters chips={chips} emptyResetHref={listing.totalItems === 0 && chips.length > 0 ? resetHref : undefined} />
        {listing.totalItems === 0 && search ? (
            <div className="grid gap-3 rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
              <p>Keine Produkte für „{search}“ gefunden.</p>
              <Link href={cataloguePageHref(pathname, omitCatalogueParams(canonical, ["q"]), 1)} className="mx-auto min-h-11 rounded-lg px-3 py-2 font-medium text-primary underline underline-offset-4">Suche löschen</Link>
            </div>
          ) : !(listing.totalItems === 0 && chips.length > 0) ? (
            listing.totalItems === 0 && emptyState ? emptyState :
              <ProductGrid products={listing.items} categories={categoryLabels} headingAs="h2" />
          ) : null}
        <CataloguePagination pathname={pathname} page={listing.page} totalPages={listing.totalPages} searchParams={canonical} />
      </section>
    </div>
  );
}
