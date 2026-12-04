import { storeConfig } from "../config/store";

const currencyFormatter = new Intl.NumberFormat(storeConfig.locale, {
  style: "currency",
  currency: storeConfig.currency,
});

const numberFormatter = new Intl.NumberFormat(storeConfig.locale);

const dateFormatter = new Intl.DateTimeFormat(storeConfig.locale, {
  dateStyle: "medium",
  timeZone: storeConfig.timeZone,
});

export function formatCurrency(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("Currency amounts must be safe integers in cents.");
  }

  // A decimal string preserves every cent up to Number.MAX_SAFE_INTEGER.
  const digits = Math.abs(cents).toString().padStart(3, "0");
  const sign = cents < 0 ? "-" : "";
  const amount = `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}` as `${number}`;

  return currencyFormatter.format(amount);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError("The number must be finite.");
  }

  return numberFormatter.format(value);
}

export function formatProductCount(value: number): string {
  return `${formatNumber(value)} ${value === 1 ? "Produkt" : "Produkte"}`;
}

export function formatDate(value: Date | number): string {
  const date = typeof value === "number" ? new Date(value) : value;

  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new RangeError("The date must be valid.");
  }

  return dateFormatter.format(date);
}
