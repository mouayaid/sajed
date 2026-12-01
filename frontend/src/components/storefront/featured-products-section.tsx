import { ProductGrid } from "@/components/products/product-grid";
import type { Category } from "@/types/category";
import type { Product } from "@/types/product";
import { SectionHeading } from "./section-heading";

export function FeaturedProductsSection({
  products,
  categories,
}: {
  products: readonly Product[];
  categories: readonly Category[];
}) {
  return (
    <section id="ausgewaehlt" aria-labelledby="ausgewaehlt-heading" className="space-y-4 sm:space-y-5">
      <SectionHeading
        id="ausgewaehlt-heading"
        title="Für dich ausgewählt"
        description="Entdecke unsere Produktauswahl."
      />
      <ProductGrid products={products} categories={categories} layout="collection" />
    </section>
  );
}
