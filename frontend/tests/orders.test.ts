import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyAddress } from "../src/lib/checkout";
import { isOrderNumber, orderSubmission } from "../src/lib/orders";

const delivery = { ...emptyAddress, firstName: "Ada", lastName: "Muster", street: "Teststraße",
  houseNumber: "1", postalCode: "01067", city: "Dresden" };
const details = { email: "orders@example.test", delivery };

test("recognizes only canonical order numbers used in same-origin routes", () => {
  assert.equal(isOrderNumber("SAJED-0123456789ABCDEF0123"), true);
  for (const invalid of ["SAJED-abc", "/SAJED-0123456789ABCDEF0123", "SAJED-0123456789ABCDEF0123?x", "https://example.test"]) {
    assert.equal(isOrderNumber(invalid), false);
  }
});

test("retains the idempotency key for semantically equivalent retries", () => {
  const first = orderSubmission(details, "A".repeat(64), null, () => "first");
  const retry = orderSubmission({ ...details, email: ` ${details.email} `, billing: { ...delivery } },
    "a".repeat(64), first, () => "unexpected");
  assert.equal(retry, first);
});

test("rotates the idempotency key when the accepted cart or effective address changes", () => {
  const version = "A".repeat(64);
  const first = orderSubmission(details, version, null, () => "first");
  assert.equal(orderSubmission(details, "B".repeat(64), first, () => "changed-cart").idempotencyKey, "changed-cart");
  assert.equal(orderSubmission({ ...details, billing: { ...delivery, city: "Berlin" } }, version, first,
    () => "changed-address").idempotencyKey, "changed-address");
});
