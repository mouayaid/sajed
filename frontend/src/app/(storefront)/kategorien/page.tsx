import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { CategoryGrid } from "@/components/storefront/category-grid";
import { storefrontRoutes } from "@/config/navigation";
import { catalogService } from "@/services/catalog.service";

const title = "Unsere Kategorien";
const description = "Entdecke unsere vielfältigen Kategorien und finde passende Produkte für deinen Alltag.";

export const metadata: Metadata = { title, description };

async function RootCategories() {
  const categories = (await catalogService.getCategories()).filter(({ parentCategoryId }) => parentCategoryId === undefined);
  const productCounts = await catalogService.getCategoryProductCounts(categories.map(({ id }) => id));

  return <CategoryGrid categories={categories} productCounts={productCounts} headingAs="h2" className="mt-5 sm:mt-7" />;
}

export default function CategoriesPage() {
  return (
    <Container className="pt-3 pb-10 sm:pt-5 sm:pb-12 lg:pb-16">
      <CatalogueBreadcrumbs current={storefrontRoutes.categories.label} />
      <div className="mt-3 sm:mt-4">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight text-primary sm:text-4xl lg:text-5xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>
      </div>
      <Suspense fallback={
        <div className="mt-5 min-h-svh border-t border-border pt-4 sm:mt-7">
          <p role="status" className="text-sm text-muted-foreground">Kategorien werden geladen …</p>
        </div>
      }>
        <RootCategories />
      </Suspense>
    </Container>
  );
}
