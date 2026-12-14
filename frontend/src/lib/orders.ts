import type { CheckoutAddress, CheckoutDetails } from "./checkout";

export function isOrderNumber(value: string) {
  return /^SAJED-[A-F0-9]{20}$/.test(value);
}

export type OrderSubmission = {
  fingerprint: string;
  idempotencyKey: string;
};

export function orderSubmission(
  details: CheckoutDetails, cartVersion: string, previous: OrderSubmission | null, createKey: () => string,
): OrderSubmission {
  const address = (value: CheckoutAddress) => [
    value.firstName, value.lastName, value.street, value.houseNumber, value.addressLine2, value.postalCode, value.city, value.country,
  ].map(field => field.trim());
  const fingerprint = JSON.stringify([
    cartVersion.toUpperCase(), details.email.trim(), address(details.delivery), address(details.billing ?? details.delivery),
  ]);
  return previous?.fingerprint === fingerprint ? previous : { fingerprint, idempotencyKey: createKey() };
}

export type OrderAddress = Omit<CheckoutAddress, "addressLine2"> & { addressLine2: string | null };

export type OrderSummary = {
  orderNumber: string;
  status: "pending_payment";
  currency: "EUR";
  contactEmail: string;
  subtotalCents: number;
  createdAt: string;
  delivery: OrderAddress;
  billing: OrderAddress;
  items: {
    position: number;
    productName: string;
    variantDescription: string;
    sku: string;
    unitPriceCents: number;
    quantity: number;
    subtotalCents: number;
  }[];
};
