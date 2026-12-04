import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { CatalogueListing, CatalogueLoading } from "@/components/storefront/catalogue-listing";
import { categoryHref, storefrontRoutes } from "@/config/navigation";
import { catalogService } from "@/services/catalog.service";

const getCategory = cache(async (slug: string) => {
  const category = await catalogService.getCategoryBySlug(slug);
  if (!category) notFound();
  return category;
});

export async function generateStaticParams() {
  const categories = await catalogService.getCategories();
  // Cache Components needs one build sample even when the catalogue is empty.
  return categories.length ? categories.map(({ slug }) => ({ slug })) : [{ slug: "-" }];
}

export async function generateMetadata({ params }: PageProps<"/kategorien/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  return { title: category.name, description: category.description };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/kategorien/[slug]">) {
  const { slug } = await params;
  const [category, categories] = await Promise.all([getCategory(slug), catalogService.getCategories()]);
  const byId = new Map(categories.map((entry) => [entry.id, entry]));
  const ancestors = [];
  let parent = category.parentCategoryId === undefined ? undefined : byId.get(category.parentCategoryId);
  while (parent) {
    ancestors.unshift({ href: categoryHref(parent.slug), label: parent.name });
    parent = parent.parentCategoryId === undefined ? undefined : byId.get(parent.parentCategoryId);
  }

  return (
    <Container className="pt-3 pb-10 sm:pt-5 sm:pb-12 lg:pb-16">
      <CatalogueBreadcrumbs current={category.name} parents={[storefrontRoutes.categories, ...ancestors]} />
      <div className="mt-3 sm:mt-4">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight wrap-anywhere text-primary sm:text-4xl lg:text-5xl">{category.name}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{category.description}</p>
      </div>
      <Suspense fallback={<CatalogueLoading>Produkte werden geladen …</CatalogueLoading>}>
        <CatalogueListing
          pathname={categoryHref(category.slug)}
          searchParams={searchParams}
          categorySlug={category.slug}
          categories={categories}
          emptyState={(
            <div className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              <p>In dieser Kategorie sind derzeit keine Produkte verfügbar.</p>
              <Link href={storefrontRoutes.products.href} className="mt-1 inline-flex min-h-11 items-center rounded-sm font-medium text-primary underline underline-offset-4">
                {storefrontRoutes.products.label}
              </Link>
            </div>
          )}
        />
      </Suspense>
    </Container>
  );
}
