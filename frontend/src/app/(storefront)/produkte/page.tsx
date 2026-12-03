import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { ProductGrid } from "@/components/products/product-grid";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { storefrontRoutes } from "@/config/navigation";
import { cataloguePageHref, parseCataloguePage, type CatalogueSearchParams } from "@/lib/catalogue-pagination";
import { formatNumber } from "@/lib/format";
import { catalogService } from "@/services/catalog.service";
import { CataloguePagination } from "./catalogue-pagination";

const title = storefrontRoutes.products.label;
const description = "Entdecke das vielfältige Produktsortiment von SAJED für Haushalt, Freizeit, Mode, Zubehör und deinen Alltag.";

export async function generateMetadata({ searchParams }: PageProps<"/produkte">): Promise<Metadata> {
  const page = parseCataloguePage((await searchParams).page) ?? 1;

  return { title: page === 1 ? title : `${title} – Seite ${formatNumber(page)}`, description };
}

async function CatalogueListing({ searchParams }: { searchParams: Promise<CatalogueSearchParams> }) {
  const query = await searchParams;
  const page = parseCataloguePage(query.page);

  if (page === null || query.page === "1") redirect(cataloguePageHref(query, 1));

  const [listing, categories] = await Promise.all([
    catalogService.getProducts({ page }),
    catalogService.getCategories(),
  ]);

  if (page > Math.max(1, listing.totalPages)) redirect(cataloguePageHref(query, 1));

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border pt-4 pb-3 sm:mt-7 sm:pb-4">
        <p className="text-sm font-medium text-primary">
          {formatNumber(listing.totalItems)} {listing.totalItems === 1 ? "Produkt" : "Produkte"}
        </p>
      </div>
      <ProductGrid products={listing.items} categories={categories} headingAs="h2" />
      <CataloguePagination page={listing.page} totalPages={listing.totalPages} searchParams={query} />
    </>
  );
}

export default function CataloguePage({ searchParams }: PageProps<"/produkte">) {
  return (
    <Container className="pt-3 pb-10 sm:pt-5 sm:pb-12 lg:pb-16">
      <Breadcrumb aria-label="Brotkrumennavigation">
        <BreadcrumbList role="list">
          <BreadcrumbItem>
            <Link
              href={storefrontRoutes.home.href}
              className="inline-flex min-h-11 items-center rounded-sm text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
            >
              {storefrontRoutes.home.label}
            </Link>
          </BreadcrumbItem>
          <BreadcrumbSeparator>/</BreadcrumbSeparator>
          <BreadcrumbItem><BreadcrumbPage role={undefined} aria-disabled={undefined}>Produkte</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="mt-3 sm:mt-4">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight text-primary sm:text-4xl lg:text-5xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Entdecke unser vielfältiges Sortiment und finde passende Produkte für deinen Alltag.
        </p>
      </div>
      <Suspense fallback={
        <div className="mt-5 min-h-svh border-t border-border pt-4 sm:mt-7">
          <p role="status" className="text-sm text-muted-foreground">Produkte werden geladen …</p>
        </div>
      }>
        <CatalogueListing searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
