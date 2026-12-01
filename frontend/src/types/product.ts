import type { CategoryId } from "./category";

export type ProductStatus = "draft" | "published" | "archived";

export type InventoryAvailability = "unavailable" | "out-of-stock" | "low-stock" | "in-stock";

export interface ProductImage {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly displayOrder: number;
  readonly isPrimary: boolean;
}

export interface ProductAttribute {
  readonly name: string;
  readonly value: string;
}

export interface ProductOptionValue {
  readonly id: string;
  readonly label: string;
}

export interface ProductOption {
  readonly id: string;
  readonly name: string;
  readonly values: readonly ProductOptionValue[];
}

// Keys are option IDs and values are option value IDs.
export type SelectedOptionValues = Readonly<Record<string, string>>;

export interface ProductVariant {
  readonly id: string;
  readonly sku: string;
  /** Nonnegative safe integer amounts in cents. */
  readonly priceCents: number;
  readonly comparisonPriceCents?: number;
  readonly selectedOptions: SelectedOptionValues;
  /** A nonnegative safe integer. */
  readonly stockQuantity: number;
  readonly isActive: boolean;
  readonly isDefault: boolean;
  readonly imageId?: ProductImage["id"];
}

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly description: string;
  readonly categoryIds: readonly [primary: CategoryId, ...additional: CategoryId[]];
  readonly images: readonly ProductImage[];
  readonly attributes: readonly ProductAttribute[];
  readonly options: readonly ProductOption[];
  /** Published products have exactly one active default variant. */
  readonly variants: readonly ProductVariant[];
  readonly status: ProductStatus;
  readonly isFeatured: boolean;
  /** ISO 8601 timestamps with explicit timezones. */
  readonly createdAt: string;
  readonly updatedAt: string;
}
