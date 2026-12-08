import type { CartMerchandise } from "./cart";
import { selectedOptionLabels } from "./product-selection";
import { getActiveVariants, getVariantImage } from "./product-utils";
import type { Product } from "../types/product";

/** Projects only the purchasable merchandise needed by cart controls for one product. */
export function getProductMerchandise(product: Product): readonly CartMerchandise[] {
  return getActiveVariants(product)
    .filter(({ stockQuantity }) => stockQuantity > 0)
    .map((variant) => ({
      variantId: variant.id,
      slug: product.slug,
      name: product.name,
      image: getVariantImage(product, variant),
      options: selectedOptionLabels(product, variant.selectedOptions),
      priceCents: variant.priceCents,
      stock: variant.stockQuantity,
    }));
}
