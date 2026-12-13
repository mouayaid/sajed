import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyAddress, loginDestination, validateCheckout } from "../src/lib/checkout";

const valid = { ...emptyAddress, firstName: "Anna", lastName: "Müller", street: "Hauptstraße", houseNumber: "12 a", postalCode: "01067", city: "Dresden" };

test("accepts German contact and delivery details, with or without a separate billing address", () => {
  const details = { email: " einkauf@example.test ", delivery: valid };
  assert.deepEqual(validateCheckout(details), {});
  assert.deepEqual(validateCheckout({ ...details, billing: { ...valid, city: "Berlin", postalCode: "10115" } }), {});
});

test("reports field-specific errors for incomplete contact and unsupported or malformed addresses", () => {
  const errors = validateCheckout({
    email: "nobody@local", delivery: { ...valid, street: " ", postalCode: "1234", country: "AT" },
    billing: { ...valid, city: "x".repeat(101), addressLine2: "c\n/o", firstName: "" },
  });
  assert.deepEqual(Object.keys(errors).sort(), ["billing.addressLine2", "billing.city", "billing.firstName", "delivery.country", "delivery.postalCode", "delivery.street", "email"]);
});

test("allows only the fixed checkout return destination", () => {
  assert.equal(loginDestination("/kasse"), "/kasse");
  for (const invalid of [null, "//example.test", "https://example.test/kasse", "/\\example.test", "/kasse?next=other", "/%6basse"])
    assert.equal(loginDestination(invalid), "/");
});
