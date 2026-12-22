import assert from "node:assert/strict";
import { test } from "node:test";
import { isOrderNumber, orderLocation, readOrderRecovery } from "../src/lib/orders";

test("recognizes only canonical order numbers used in same-origin routes", () => {
  assert.equal(isOrderNumber("SAJED-0123456789ABCDEF0123"), true);
  for (const invalid of ["SAJED-abc", "/SAJED-0123456789ABCDEF0123", "SAJED-0123456789ABCDEF0123?x", "https://example.test"]) {
    assert.equal(isOrderNumber(invalid), false);
  }
});

test("accepts only a canonical order Location on the upstream origin and returns its local path", () => {
  const base = "https://backend.example.test/api/orders";
  const path = "/api/orders/SAJED-0123456789ABCDEF0123";
  assert.equal(orderLocation(path, base), path);
  assert.equal(orderLocation(`https://backend.example.test${path}`, base), path);
  for (const unsafe of [`https://other.example.test${path}`, `//other.example.test${path}`, `${path}/cancel`, `${path}?x`, "bad"]) {
    assert.equal(orderLocation(unsafe, base), undefined);
  }
});

test("recovers an opaque key only for its owner and within the two-hour window", () => {
  const entry = { owner: "customer-a", key: "6d8b02f3-6baf-435a-9160-e055ae52207b", startedAt: 123 };
  const raw = JSON.stringify(entry);
  assert.deepEqual(readOrderRecovery(raw, "customer-a", 124), entry);
  assert.equal(readOrderRecovery(raw, "customer-b", 124), null);
  assert.equal(readOrderRecovery(raw, "customer-a", 122), null);
  assert.equal(readOrderRecovery(raw, "customer-a", 123 + 2 * 60 * 60 * 1000), null);
  assert.equal(readOrderRecovery(JSON.stringify({ ...entry, key: "not-a-key" }), "customer-a", 124), null);
});
