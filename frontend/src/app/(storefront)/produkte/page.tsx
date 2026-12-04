import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { CatalogueListing, CatalogueLoading } from "@/components/storefront/catalogue-listing";
import { storefrontRoutes } from "@/config/navigation";
import { parseCataloguePage } from "@/lib/catalogue-pagination";
import { formatNumber } from "@/lib/format";

const title = storefrontRoutes.products.label;
const description = "Entdecke das vielfältige Produktsortiment von SAJED für Haushalt, Freizeit, Mode, Zubehör und deinen Alltag.";

export async function generateMetadata({ searchParams }: PageProps<"/produkte">): Promise<Metadata> {
  const page = parseCataloguePage((await searchParams).page) ?? 1;

  return { title: page === 1 ? title : `${title} – Seite ${formatNumber(page)}`, description };
}

export default function CataloguePage({ searchParams }: PageProps<"/produkte">) {
  return (
    <Container className="pt-3 pb-10 sm:pt-5 sm:pb-12 lg:pb-16">
      <CatalogueBreadcrumbs current="Produkte" />
      <div className="mt-3 sm:mt-4">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight text-primary sm:text-4xl lg:text-5xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Entdecke unser vielfältiges Sortiment und finde passende Produkte für deinen Alltag.
        </p>
      </div>
      <Suspense fallback={<CatalogueLoading>Produkte werden geladen …</CatalogueLoading>}>
        <CatalogueListing pathname={storefrontRoutes.products.href} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
