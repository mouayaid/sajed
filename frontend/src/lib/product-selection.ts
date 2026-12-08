import type { Product, SelectedOptionValues } from "../types/product";
import { getActiveVariants, getVariantBySelectedOptions } from "./product-utils";

export function initialProductSelection(product: Product): SelectedOptionValues {
  const variants = getActiveVariants(product);
  return variants.length === 1 ? variants[0].selectedOptions : {};
}

export function resolveProductVariant(product: Product, selection: SelectedOptionValues) {
  const active = getActiveVariants(product);
  if (active.length === 1) return active[0];
  return getVariantBySelectedOptions(product, selection);
}

export function availableOptionValues(product: Product, selection: SelectedOptionValues, optionIndex: number): ReadonlySet<string> {
  const option = product.options[optionIndex];
  const earlierOptions = product.options.slice(0, optionIndex);
  return new Set(getActiveVariants(product)
    .filter((variant) => earlierOptions.every(({ id }) => !selection[id] || variant.selectedOptions[id] === selection[id]))
    .map((variant) => variant.selectedOptions[option.id]));
}

export function selectProductOption(product: Product, previous: SelectedOptionValues, optionId: string, value: string): SelectedOptionValues {
  const result: Record<string, string> = Object.create(null);
  for (const [index, option] of product.options.entries()) {
    const selected = option.id === optionId ? value : previous[option.id];
    if (selected && availableOptionValues(product, result, index).has(selected)) result[option.id] = selected;
  }
  return result;
}

export function selectedOptionLabels(product: Product, selection: SelectedOptionValues) {
  return product.options.flatMap(({ id, name, values }) => {
    const value = values.find((entry) => entry.id === selection[id]);
    return value ? [{ name, value: value.label }] : [];
  });
}
