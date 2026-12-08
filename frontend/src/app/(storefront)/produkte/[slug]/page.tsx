import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Container } from "@/components/layout/container";
import { ProductGallery } from "@/components/products/product-gallery";
import { ProductPurchase, ProductSelectionProvider, ProductSpecifications, SelectedVariantGallery } from "@/components/products/product-purchase";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { categoryHref, productHref, storefrontRoutes } from "@/config/navigation";
import { productNotFound } from "@/lib/product-not-found";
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
  const hasVariantImages = product.variants.some(({ isActive, imageId }) =>
    isActive && product.images.some(({ id, src }) => id === imageId && src.trim()));

  return (
    <Container className="pt-3 pb-12 sm:pt-5 lg:pb-20">
      <CatalogueBreadcrumbs current={product.name} parents={parents} />
      <ProductSelectionProvider key={product.id} product={product}>
        <article aria-labelledby="product-title" className="mt-4 grid min-w-0 gap-6 sm:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 xl:gap-16">
          {hasVariantImages ? <SelectedVariantGallery /> : <ProductGallery product={product} />}
          <div className="min-w-0 space-y-7">
            <div className="space-y-3">
              {category && <p className="text-sm font-medium text-muted-foreground">{category.name}</p>}
              <h1 id="product-title" className="text-3xl leading-tight font-semibold tracking-tight wrap-anywhere text-primary sm:text-4xl xl:text-5xl">{product.name}</h1>
              {product.shortDescription && <p className="max-w-prose text-muted-foreground">{product.shortDescription}</p>}
            </div>
            <ProductPurchase />
            {product.description && (
              <section aria-labelledby="product-description" className="space-y-2">
                <h2 id="product-description" className="text-xl font-semibold text-primary">Beschreibung</h2>
                <p className="max-w-prose whitespace-pre-line break-words">{product.description}</p>
              </section>
            )}
            <ProductSpecifications />
          </div>
        </article>
      </ProductSelectionProvider>
    </Container>
  );
}
