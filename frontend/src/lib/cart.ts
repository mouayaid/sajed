import type { ProductImage } from "../types/product";

export interface CartMerchandise {
  readonly variantId: string;
  readonly slug: string;
  readonly name: string;
  readonly image: ProductImage | null;
  readonly options: readonly { name: string; value: string }[];
  readonly priceCents: number;
  readonly stock: number;
}

export interface CartItem {
  readonly variantId: string;
  readonly quantity: number;
}

export type CartInventory = ReadonlyMap<string, CartMerchandise>;

export const cartStorageKey = "sajed.cart";
const storageVersion = 1;
const maxStorageLength = 32_768;
const mergeMetadataAllowance = 256;
const maxInteger = Number.MAX_SAFE_INTEGER;

export function cartTotals(items: readonly CartItem[], inventory: CartInventory) {
  let quantity = 0;
  let subtotalCents = 0;
  for (const item of items) {
    quantity += item.quantity;
    const product = inventory.get(item.variantId);
    if (!product) continue;
    subtotalCents += item.quantity * product.priceCents;
  }
  return { quantity, subtotalCents };
}

export function cartQuantityLimit(items: readonly CartItem[], inventory: CartInventory, variantId: string): number {
  const product = inventory.get(variantId);
  if (!product) return 0;

  const other = cartTotals(items.filter((item) => item.variantId !== variantId), inventory);
  const moneyLimit = product.priceCents === 0 ? maxInteger : Math.floor((maxInteger - other.subtotalCents) / product.priceCents);
  return Math.min(product.stock, maxInteger - other.quantity, moneyLimit);
}

function isQuantity(quantity: unknown): quantity is number {
  return typeof quantity === "number" && Number.isSafeInteger(quantity) && quantity > 0;
}

function replaceQuantity(items: readonly CartItem[], variantId: string, quantity: number): readonly CartItem[] {
  if (!items.some((item) => item.variantId === variantId)) return [...items, { variantId, quantity }];
  return items.map((item) => item.variantId === variantId ? { variantId, quantity } : item);
}

export function addCartItem(items: readonly CartItem[], inventory: CartInventory, variantId: string, quantity: number): readonly CartItem[] | null {
  const current = items.find((item) => item.variantId === variantId)?.quantity ?? 0;
  if (!isQuantity(quantity) || quantity > cartQuantityLimit(items, inventory, variantId) - current) return null;
  return replaceQuantity(items, variantId, current + quantity);
}

export function changeCartQuantity(items: readonly CartItem[], inventory: CartInventory, variantId: string, quantity: number): readonly CartItem[] | null {
  if (!items.some((item) => item.variantId === variantId) || !isQuantity(quantity) ||
    quantity > cartQuantityLimit(items, inventory, variantId)) return null;
  return replaceQuantity(items, variantId, quantity);
}

export function removeCartItem(items: readonly CartItem[], variantId: string): readonly CartItem[] {
  return items.filter((item) => item.variantId !== variantId);
}

export function writeCart(items: readonly CartItem[]): string {
  return JSON.stringify({ version: storageVersion, items });
}

export function readCartIdentities(raw: string | null): readonly CartItem[] {
  if (!raw || raw.length > maxStorageLength + mergeMetadataAllowance) return [];
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof stored !== "object" || stored === null || !("version" in stored) || stored.version !== storageVersion ||
    !("items" in stored) || !Array.isArray(stored.items)) return [];
  if (raw.length > maxStorageLength && (!("mergeId" in stored) || typeof stored.mergeId !== "string" ||
    JSON.stringify({ version: storageVersion, items: stored.items }).length > maxStorageLength)) return [];

  let items: readonly CartItem[] = [];
  for (const item of stored.items) {
    if (typeof item?.variantId !== "string" || !isQuantity(item.quantity)) continue;
    const current = items.find((entry) => entry.variantId === item.variantId)?.quantity ?? 0;
    const available = maxInteger - current;
    if (available > 0) items = replaceQuantity(items, item.variantId, current + Math.min(item.quantity, available));
  }
  return items;
}

export function readCart(raw: string | null, inventory?: CartInventory): readonly CartItem[] {
  const identities = readCartIdentities(raw);
  if (!inventory) return identities;

  let items: readonly CartItem[] = [];
  for (const item of identities) {
    if (!inventory.has(item.variantId)) continue;
    const current = items.find((entry) => entry.variantId === item.variantId)?.quantity ?? 0;
    const available = cartQuantityLimit(items, inventory, item.variantId) - current;
    if (available > 0) items = replaceQuantity(items, item.variantId, current + Math.min(item.quantity, available));
  }
  return items;
}
