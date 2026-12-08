import assert from "node:assert/strict";
import { test } from "node:test";
import { mockProducts } from "../src/data/mock-products";
import {
  addCartItem, cartQuantityLimit, cartTotals, changeCartQuantity, readCart, removeCartItem, writeCart,
  type CartInventory, type CartItem,
} from "../src/lib/cart";
import { availableOptionValues, initialProductSelection, resolveProductVariant, selectedOptionLabels, selectProductOption } from "../src/lib/product-selection";
import { getVariantImage } from "../src/lib/product-utils";
import { getCartCatalogue } from "../src/services/cart-catalogue";

const products = new Map(mockProducts.map((product) => [product.slug, product]));
const belt = products.get("guertel")!;
const mug = products.get("keramik-tasse")!;
const organizer = products.get("bambus-organizer")!;
const basket = products.get("aufbewahrungskorb")!;
const catalogue = await getCartCatalogue();
const inventory: CartInventory = new Map(catalogue.map((entry) => [entry.variantId, entry]));
const shortBelt = "var_0801";
const longBelt = "var_0802";

test("automatically selects the only active variant and keeps multivariant choices explicit", () => {
  assert.equal(resolveProductVariant(organizer, initialProductSelection(organizer))?.sku, "SAJ-0201");
  assert.deepEqual(initialProductSelection(belt), {});
  assert.equal(resolveProductVariant(belt, {}), null);
  assert.equal(resolveProductVariant(belt, { color: "black" }), null);
});

test("resolves valid combinations, exposes sold-out variants and excludes inactive choices", () => {
  assert.equal(resolveProductVariant(belt, { color: "black", size: "95" })?.sku, "SAJ-0802");
  assert.equal(resolveProductVariant(belt, { color: "brown", size: "95" })?.stockQuantity, 0);
  assert.equal(resolveProductVariant(belt, { color: "brown", size: "85" }), null);
  assert.equal(resolveProductVariant(mug, { color: "clay" }), null);
  assert.equal(availableOptionValues(mug, {}, 0).has("clay"), false);
});

test("changing an upstream choice clears incompatible details and preserves compatible ones", () => {
  const selection = selectProductOption(belt, { color: "black", size: "85" }, "color", "brown");
  assert.equal(selection.color, "brown");
  assert.equal(selection.size, undefined);
  assert.deepEqual([...availableOptionValues(belt, selection, 1)], ["95"]);
  const compatible = selectProductOption(belt, { color: "black", size: "95" }, "color", "brown");
  assert.equal(compatible.size, "95");
  assert.deepEqual(selectedOptionLabels(belt, compatible), [{ name: "Farbe", value: "Braun" }, { name: "Länge", value: "95 cm" }]);
});

test("resolves a selected variant's image and falls back to the primary image", () => {
  const variant = { ...basket.variants[0], imageId: basket.images[1].id };
  const product = { ...basket, variants: [variant, basket.variants[1]] };
  const selected = resolveProductVariant(product, { size: "small" });
  assert.equal(getVariantImage(product, selected)?.id, basket.images[1].id);
  assert.equal(getVariantImage(product, resolveProductVariant(product, { size: "large" }))?.id, basket.images[0].id);
});

test("projects only purchasable variants and uses catalogue prices and stock", () => {
  assert.equal(inventory.get(shortBelt)?.priceCents, 1990);
  assert.equal(inventory.get(shortBelt)?.stock, 8);
  assert.equal(inventory.get("var_0803"), undefined);
  assert.equal(inventory.get("var_0104"), undefined);
  assert.equal(inventory.get("var_0601"), undefined);
});

test("combines repeat additions and keeps variants separate with precise cent totals", () => {
  const first = addCartItem([], inventory, shortBelt, 2)!;
  const second = addCartItem(first, inventory, shortBelt, 1)!;
  const combined = addCartItem(second, inventory, longBelt, 2)!;
  assert.deepEqual(combined, [{ variantId: shortBelt, quantity: 3 }, { variantId: longBelt, quantity: 2 }]);
  assert.deepEqual(cartTotals(combined, inventory), { quantity: 5, subtotalCents: 9950 });
  assert.equal(first[0].quantity, 2);
});

test("rejects invalid adds and updates, including repeated additions beyond stock", () => {
  const items = addCartItem([], inventory, longBelt, 2)!;
  assert.equal(addCartItem(items, inventory, longBelt, 1), null);
  for (const variantId of ["var_0803", "var_0104", "unknown"]) assert.equal(addCartItem(items, inventory, variantId, 1), null);
  for (const quantity of [0, -1, 0.5, Infinity, 3]) {
    assert.equal(addCartItem([], inventory, longBelt, quantity), null);
    assert.equal(changeCartQuantity(items, inventory, longBelt, quantity), null);
  }
  assert.equal(changeCartQuantity(items, inventory, shortBelt, 1), null);
  assert.deepEqual(changeCartQuantity(items, inventory, longBelt, 1), [{ variantId: longBelt, quantity: 1 }]);
  assert.deepEqual(removeCartItem(items, longBelt), []);
});

test("round-trips valid saved items using only variant identities and quantities", () => {
  const items: readonly CartItem[] = [{ variantId: shortBelt, quantity: 2 }, { variantId: longBelt, quantity: 1 }];
  assert.deepEqual(readCart(writeCart(items), inventory), items);
  assert.deepEqual(JSON.parse(writeCart([])), { version: 1, items: [] });
});

test("discards corrupt storage, unknown schemas and oversized payloads", () => {
  for (const bad of [null, "{", "null", "[]", '{"version":2,"items":[]}', `{"version":1,"items":[${"null,".repeat(7000)}null]}`]) {
    assert.deepEqual(readCart(bad, inventory), []);
  }
});

test("sanitizes outdated carts, caps duplicated quantities and ignores supplied pricing", () => {
  const raw = JSON.stringify({ version: 1, items: [
    null, { variantId: "__proto__", quantity: 1 }, { variantId: "var_0803", quantity: 1 },
    { variantId: shortBelt, quantity: "3" }, { variantId: longBelt, quantity: 1, priceCents: 1, stock: 900 },
    { variantId: longBelt, quantity: 33 }, { variantId: shortBelt, quantity: 999 },
  ] });
  const items = readCart(raw, inventory);
  assert.deepEqual(items, [{ variantId: longBelt, quantity: 2 }, { variantId: shortBelt, quantity: 8 }]);
  assert.deepEqual(cartTotals(items, inventory), { quantity: 10, subtotalCents: 19900 });
});

test("keeps aggregate quantities and cents within safe integer bounds", () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  const large = new Map([
    [shortBelt, { ...inventory.get(shortBelt)!, priceCents: maximum - 3, stock: 9 }],
    [longBelt, { ...inventory.get(longBelt)!, priceCents: 2, stock: 9 }],
  ]);
  const items = addCartItem([], large, shortBelt, 1)!;
  assert.equal(cartQuantityLimit(items, large, longBelt), 1);
  assert.equal(addCartItem(items, large, longBelt, 2), null);
  assert.deepEqual(cartTotals(addCartItem(items, large, longBelt, 1)!, large), { quantity: 2, subtotalCents: maximum - 1 });
});
