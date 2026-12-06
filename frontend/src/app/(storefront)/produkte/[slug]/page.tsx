import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Container } from "@/components/layout/container";
import { ProductAvailability } from "@/components/products/product-availability";
import { ProductGallery } from "@/components/products/product-gallery";
import { ProductPrice } from "@/components/products/product-price";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { categoryHref, productHref, storefrontRoutes } from "@/config/navigation";
import { productNotFound } from "@/lib/product-not-found";
import { getActiveVariants, getProductAvailability } from "@/lib/product-utils";
import { catalogService } from "@/services/catalog.service";

const findProduct = cache((slug: string) => catalogService.getProductBySlug(slug));

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/produkte/[slug]">): Promise<Metadata> {
  const product = await findProduct((await params).slug);
  if (!product) return { title: productNotFound.title, robots: { index: false } };

  return {
    title: product.name,
    description: product.shortDescription.trim() || product.description,
    alternates: { canonical: productHref(product.slug) },
  };
}

export default async function ProductDetailPage({ params }: PageProps<"/produkte/[slug]">) {
  const product = await findProduct((await params).slug);
  if (!product) notFound();

  const categories = await catalogService.getCategories();
  const category = product.categoryIds
    .map((id) => categories.find((entry) => entry.id === id))
    .find((entry) => entry !== undefined);
  const parents = [
    { href: storefrontRoutes.products.href, label: "Produkte" },
    ...(category ? [{ href: categoryHref(category.slug), label: category.name }] : []),
  ];
  const activeVariants = getActiveVariants(product);
  const sku = activeVariants.length === 1 ? activeVariants[0].sku : undefined;

  return (
    <Container className="pt-3 pb-12 sm:pt-5 lg:pb-20">
      <CatalogueBreadcrumbs current={product.name} parents={parents} />
      <article aria-labelledby="product-title" className="mt-4 grid min-w-0 gap-6 sm:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 xl:gap-16">
        <ProductGallery product={product} />
        <div className="min-w-0 space-y-7">
          <div className="space-y-3">
            {category && <p className="text-sm font-medium text-muted-foreground">{category.name}</p>}
            <h1 id="product-title" className="text-3xl leading-tight font-semibold tracking-tight wrap-anywhere text-primary sm:text-4xl xl:text-5xl">{product.name}</h1>
            {product.shortDescription && <p className="max-w-prose text-muted-foreground">{product.shortDescription}</p>}
          </div>
          <div className="space-y-2 rounded-xl border border-border bg-card p-4 sm:p-5">
            <ProductPrice product={product} className="text-2xl sm:text-2xl" />
            <ProductAvailability availability={getProductAvailability(product)} className="text-sm/5" />
          </div>
          {product.description && (
            <section aria-labelledby="product-description" className="space-y-2">
              <h2 id="product-description" className="text-xl font-semibold text-primary">Beschreibung</h2>
              <p className="max-w-prose whitespace-pre-line break-words">{product.description}</p>
            </section>
          )}
          {(product.attributes.length > 0 || sku) && (
            <section aria-labelledby="product-specifications" className="space-y-2">
              <h2 id="product-specifications" className="text-xl font-semibold text-primary">Produktdetails</h2>
              <dl className="divide-y divide-border rounded-xl border border-border bg-card px-4 sm:px-5">
                {product.attributes.map(({ name, value }) => (
                  <div key={name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 py-3 text-sm wrap-anywhere">
                    <dt className="font-medium text-primary">{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
                {sku && (
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 py-3 text-sm wrap-anywhere">
                    <dt className="font-medium text-primary">Artikelnummer</dt>
                    <dd>{sku}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </div>
      </article>
    </Container>
  );
}
