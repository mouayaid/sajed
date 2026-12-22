import type { CheckoutAddress } from "./checkout";

export function isOrderNumber(value: string) {
  return /^SAJED-[A-F0-9]{20}$/.test(value);
}

export function orderLocation(value: string, upstream: string) {
  try {
    const base = new URL(upstream);
    const target = new URL(value, base);
    const prefix = "/api/orders/";
    if (target.origin === base.origin && !target.username && !target.password && !target.search && !target.hash &&
      target.pathname.startsWith(prefix) && isOrderNumber(target.pathname.slice(prefix.length))) return target.pathname;
  } catch { /* Upstream sent an invalid URI. */ }
}

export const orderRecoveryKey = "sajed.order.recovery";
export const orderChangeKey = "sajed.order.change";
const recoveryLifetime = 2 * 60 * 60 * 1000;
type Recovery = { owner: string; key: string; startedAt: number };

export function readOrderRecovery(value: string | null, owner: string, now: number): Recovery | null {
  if (!value || value.length > 256) return null;
  try {
    const entry = JSON.parse(value) as Partial<Recovery> | null;
    if (entry?.owner !== owner || typeof entry.key !== "string" ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(entry.key) ||
      !Number.isSafeInteger(entry.startedAt) || entry.startedAt! > now || now - entry.startedAt! >= recoveryLifetime) return null;
    return { owner, key: entry.key, startedAt: entry.startedAt! };
  } catch { return null; }
}

export function getOrderRecovery(owner: string) {
  try { return readOrderRecovery(sessionStorage.getItem(orderRecoveryKey), owner, Date.now()); }
  catch { return null; }
}

export function saveOrderRecovery(owner: string, key: string) {
  try { sessionStorage.setItem(orderRecoveryKey, JSON.stringify({ owner, key, startedAt: Date.now() } satisfies Recovery)); }
  catch { /* An in-page retry can still reuse the key. */ }
}

export function clearOrderRecovery(owner: string, key: string) {
  try { if (getOrderRecovery(owner)?.key === key) sessionStorage.removeItem(orderRecoveryKey); }
  catch { /* Storage may be blocked. */ }
}

export type OrderAddress = Omit<CheckoutAddress, "addressLine2"> & { addressLine2: string | null };

export type OrderSummary = {
  orderNumber: string;
  status: "pending_payment" | "expired" | "cancelled";
  currency: "EUR";
  contactEmail: string;
  subtotalCents: number;
  createdAt: string;
  delivery: OrderAddress;
  billing: OrderAddress;
  reservation: {
    status: "active" | "expired" | "released" | "unreserved";
    isReserved: boolean;
    expiresAt: string | null;
    canCancel: boolean;
    serverTime: string;
  };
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
