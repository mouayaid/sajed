import { storeConfig } from "../config/store";

export const maxSearchLength = 128;

export function normalizeSearch(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase(storeConfig.locale)
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss");
}

export function normalizeSearchInput(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, maxSearchLength);
}
