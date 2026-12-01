import type {
  InventoryAvailability,
  Product,
  ProductImage,
  ProductVariant,
  SelectedOptionValues,
} from "../types/product";
import { formatCurrency } from "./format";

const lowStockThreshold = 5;

export function getDefaultVariant(product: Product): ProductVariant | null {
  return product.variants.find((variant) => variant.isActive && variant.isDefault) ?? null;
}

export function getActiveVariants(product: Product): readonly ProductVariant[] {
  return product.variants.filter((variant) => variant.isActive);
}

export interface ProductPriceRange {
  readonly minCents: number;
  readonly maxCents: number;
}

export function getProductPriceRange(product: Product): ProductPriceRange | null {
  const [first, ...remaining] = getActiveVariants(product);
  if (!first) return null;

  let minCents = first.priceCents;
  let maxCents = first.priceCents;
  for (const { priceCents } of remaining) {
    minCents = Math.min(minCents, priceCents);
    maxCents = Math.max(maxCents, priceCents);
  }
  return { minCents, maxCents };
}

export function getMinimumVariantPrice(product: Product): number | null {
  return getProductPriceRange(product)?.minCents ?? null;
}

export function getMaximumVariantPrice(product: Product): number | null {
  return getProductPriceRange(product)?.maxCents ?? null;
}

export function hasVaryingPrices(product: Product): boolean {
  const range = getProductPriceRange(product);
  return range !== null && range.minCents !== range.maxCents;
}

export function formatProductPrice(product: Product): string | null {
  const range = getProductPriceRange(product);
  if (!range) return null;

  const minimum = formatCurrency(range.minCents);
  return range.minCents === range.maxCents ? minimum : `${minimum} – ${formatCurrency(range.maxCents)}`;
}

function getStockAvailability(stockQuantity: number): InventoryAvailability {
  if (stockQuantity === 0) return "out-of-stock";
  return stockQuantity <= lowStockThreshold ? "low-stock" : "in-stock";
}

export function getVariantAvailability(variant: ProductVariant): InventoryAvailability {
  return variant.isActive ? getStockAvailability(variant.stockQuantity) : "unavailable";
}

function sumStock(variants: readonly ProductVariant[]): number {
  const total = variants.reduce((stock, variant) => stock + variant.stockQuantity, 0);
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("The total stock quantity must be a safe integer.");
  }
  return total;
}

export function getTotalActiveStock(product: Product): number {
  return sumStock(getActiveVariants(product));
}

/** Product inventory combines active variant stock, independently of publication status. */
export function getProductAvailability(product: Product): InventoryAvailability {
  const active = getActiveVariants(product);
  return active.length === 0 ? "unavailable" : getStockAvailability(sumStock(active));
}

export function getPrimaryImage(product: Product): ProductImage | null {
  let best: ProductImage | null = null;
  for (const image of product.images) {
    if (
      !best ||
      (image.isPrimary && !best.isPrimary) ||
      (image.isPrimary === best.isPrimary && image.displayOrder < best.displayOrder)
    ) {
      best = image;
    }
  }
  return best;
}

export function getVariantImage(product: Product, variant?: ProductVariant | null): ProductImage | null {
  return product.images.find((image) => image.id === variant?.imageId) ?? getPrimaryImage(product);
}

export function hasSelectableOptions(product: Product): boolean {
  return product.options.some((option) => option.values.length > 0);
}

/** Returns an active variant for an exact selection, even if its stock is zero. */
export function getVariantBySelectedOptions(product: Product, selection: SelectedOptionValues): ProductVariant | null {
  const optionCount = Object.keys(selection).length;
  return getActiveVariants(product).find(({ selectedOptions }) => {
    const entries = Object.entries(selectedOptions);
    return entries.length === optionCount &&
      entries.every(([id, value]) => Object.hasOwn(selection, id) && selection[id] === value);
  }) ?? null;
}
