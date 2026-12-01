import { ProductGrid } from "@/components/products/product-grid";
import { storeConfig } from "@/config/store";
import type { Category } from "@/types/category";
import type { Product } from "@/types/product";
import { SectionHeading } from "./section-heading";

export function NewArrivalsSection({
  products,
  categories,
}: {
  products: readonly Product[];
  categories: readonly Category[];
}) {
  return (
    <section
      id="neuheiten"
      aria-labelledby="neuheiten-heading"
      tabIndex={-1}
      className="scroll-mt-4 space-y-4 focus-visible:outline-offset-4 sm:space-y-5"
    >
      <SectionHeading
        id="neuheiten-heading"
        title={`Neu bei ${storeConfig.name}`}
        description="Entdecke die neuesten Produkte."
      />
      <ProductGrid products={products} categories={categories} layout="collection" />
    </section>
  );
}
