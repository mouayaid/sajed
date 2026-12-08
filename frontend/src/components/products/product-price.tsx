import { formatCurrency } from "@/lib/format";
import { getProductPriceRange } from "@/lib/product-utils";
import { cn } from "@/lib/utils";
import type { Product, ProductVariant } from "@/types/product";

export function ProductPrice({ product, variant, className }: { product: Product; variant?: ProductVariant | null; className?: string }) {
  const range = variant ? { minCents: variant.priceCents, maxCents: variant.priceCents } : getProductPriceRange(product);

  if (!range) {
    return <p className={cn("text-sm text-muted-foreground", className)}>Preis nicht verfügbar</p>;
  }

  return (
    <p className={cn("text-base leading-snug font-semibold wrap-anywhere text-primary tabular-nums sm:text-lg", className)}>
      {range.minCents !== range.maxCents && "Ab "}
      {formatCurrency(range.minCents)}
    </p>
  );
}
