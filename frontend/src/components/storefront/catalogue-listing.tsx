import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ProductGrid } from "@/components/products/product-grid";
import { cataloguePageHref, parseCataloguePage, type CatalogueSearchParams } from "@/lib/catalogue-pagination";
import { formatProductCount } from "@/lib/format";
import { catalogService } from "@/services/catalog.service";
import type { Category } from "@/types/category";
import { CataloguePagination } from "./catalogue-pagination";

export async function CatalogueListing({ pathname, searchParams, categorySlug, categories, emptyState }: {
  pathname: string;
  searchParams: Promise<CatalogueSearchParams>;
  categorySlug?: string;
  categories?: readonly Category[];
  emptyState?: ReactNode;
}) {
  const query = await searchParams;
  const page = parseCataloguePage(query.page);
  if (page === null || query.page === "1") redirect(cataloguePageHref(pathname, query, 1));

  const [listing, categoryLabels] = await Promise.all([
    catalogService.getProducts({ page, categorySlug }),
    categories ?? catalogService.getCategories(),
  ]);
  if (page > Math.max(1, listing.totalPages)) redirect(cataloguePageHref(pathname, query, 1));

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border pt-4 pb-3 sm:mt-7 sm:pb-4">
        <p className="text-sm font-medium text-primary">{formatProductCount(listing.totalItems)}</p>
      </div>
      {listing.totalItems === 0 && emptyState ? emptyState : (
        <ProductGrid products={listing.items} categories={categoryLabels} headingAs="h2" />
      )}
      <CataloguePagination pathname={pathname} page={listing.page} totalPages={listing.totalPages} searchParams={query} />
    </>
  );
}

export function CatalogueLoading({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 min-h-svh border-t border-border pt-4 sm:mt-7">
      <p role="status" className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
