import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import type { Category } from "@/types/category";
import type { Product } from "@/types/product";
import { ProductCard } from "./product-card";

type ProductGridProps = {
  products: readonly Product[];
  categories?: readonly Category[];
  className?: string;
  headingAs?: ComponentProps<typeof ProductCard>["headingAs"];
  layout?: "catalogue" | "collection";
};

const imageSizes = {
  catalogue: "(min-width: 1440px) 260px, (min-width: 1280px) 21vw, (min-width: 1024px) 24vw, (min-width: 768px) 33vw, (min-width: 360px) 50vw, 100vw",
  collection: "(min-width: 1440px) 336px, (min-width: 1024px) 25vw, (min-width: 360px) 50vw, 100vw",
};

export function ProductGrid({ products, categories = [], className, headingAs, layout = "catalogue" }: ProductGridProps) {
  if (products.length === 0) {
    return (
      <p className={cn("rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground", className)}>
        Keine Produkte gefunden.
      </p>
    );
  }

  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return (
    <ul
      role="list"
      className={cn(
        "grid grid-cols-1 gap-3 sm:gap-4 lg:gap-5",
        layout === "catalogue"
          ? "@min-[325px]:grid-cols-2 @min-[620px]:grid-cols-3 @min-[850px]:grid-cols-4"
          : "min-[360px]:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {products.map((product) => (
        <li key={product.id} className="min-w-0">
          <ProductCard
            product={product}
            primaryCategory={categoryById.get(product.categoryIds[0])}
            headingAs={headingAs}
            imageSizes={imageSizes[layout]}
          />
        </li>
      ))}
    </ul>
  );
}
