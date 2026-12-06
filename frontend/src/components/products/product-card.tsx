import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { productHref } from "@/config/navigation";
import { getProductAvailability, hasSelectableOptions } from "@/lib/product-utils";
import { cn } from "@/lib/utils";
import type { Category } from "@/types/category";
import type { Product } from "@/types/product";
import { ProductAvailability } from "./product-availability";
import { ProductImage } from "./product-image";
import { ProductPrice } from "./product-price";

type ProductCardProps = {
  product: Product;
  primaryCategory?: Category;
  headingAs?: "h2" | "h3" | "h4";
  imageSizes?: string;
};

export function ProductCard({
  product,
  primaryCategory,
  headingAs: Heading = "h3",
  imageSizes,
}: ProductCardProps) {
  const availability = getProductAvailability(product);
  const hasStock = availability === "in-stock" || availability === "low-stock";
  const actionLabel = hasStock
    ? hasSelectableOptions(product) ? "Optionen auswählen" : "In den Warenkorb"
    : "Nicht verfügbar";
  const categoryName = primaryCategory?.id === product.categoryIds[0] ? primaryCategory.name : null;

  return (
    <article className="h-full min-w-0" lang="de">
      <Card className="h-full gap-0 py-0 shadow-xs ring-border">
        <ProductImage product={product} sizes={imageSizes} className="shrink-0 border-b border-border/60" />
        <CardContent className="flex flex-1 flex-col p-3 sm:p-4">
          {categoryName && (
            <p className="mb-1 text-xs leading-snug font-medium wrap-anywhere text-muted-foreground">
              {categoryName}
            </p>
          )}
          <Heading className="text-base leading-snug font-semibold wrap-anywhere hyphens-auto text-primary">
            <Link href={productHref(product.slug)} prefetch={false}
              className="flex min-h-11 w-fit max-w-full items-center rounded-sm underline decoration-primary/45 underline-offset-4 hover:decoration-primary focus-visible:outline-ring">
              {product.name}
            </Link>
          </Heading>
          {product.shortDescription && (
            <p className="mt-2 text-sm leading-snug wrap-anywhere hyphens-auto text-muted-foreground">
              {product.shortDescription}
            </p>
          )}

          <div className="mt-auto pt-4">
            <div className="space-y-1.5 border-t border-border/65 pt-3">
              <ProductPrice product={product} />
              <ProductAvailability availability={availability} />
            </div>
            <button
              type="button"
              disabled
              className={cn(
                buttonVariants({ variant: hasStock ? "outline" : "secondary" }),
                "mt-3 h-auto min-h-11 w-full px-2 py-1.5 text-center text-xs leading-snug wrap-anywhere whitespace-normal transition-none sm:text-sm disabled:opacity-100",
                hasStock
                  ? "disabled:border-primary/35 disabled:bg-card disabled:text-primary"
                  : "disabled:bg-muted disabled:text-foreground",
              )}
            >
              {actionLabel}
            </button>
          </div>
        </CardContent>
      </Card>
    </article>
  );
}
