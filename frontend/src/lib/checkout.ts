export const checkoutPath = "/kasse";
export const checkoutLoginPath = "/anmelden?weiter=%2Fkasse";

export function loginDestination(value: string | null) {
  return value === checkoutPath ? checkoutPath : "/";
}

export const addressFields = [
  { name: "firstName", label: "Vorname", autocomplete: "given-name", max: 80 },
  { name: "lastName", label: "Nachname", autocomplete: "family-name", max: 80 },
  { name: "street", label: "Straße", autocomplete: "address-line1", max: 120 },
  { name: "houseNumber", label: "Hausnummer", max: 20 },
  { name: "addressLine2", label: "Adresszusatz (optional)", autocomplete: "address-line2", max: 120 },
  { name: "postalCode", label: "Postleitzahl", autocomplete: "postal-code", max: 5 },
  { name: "city", label: "Ort", autocomplete: "address-level2", max: 100 },
] as const;

export type AddressField = (typeof addressFields)[number]["name"] | "country";
export type CheckoutAddress = Record<AddressField, string>;
export type CheckoutDetails = { email: string; delivery: CheckoutAddress; billing?: CheckoutAddress };
export type CheckoutErrors = Record<string, string>;

export const emptyAddress: CheckoutAddress = {
  firstName: "", lastName: "", street: "", houseNumber: "", addressLine2: "", postalCode: "", city: "", country: "DE",
};

export function validateCheckout(details: CheckoutDetails) {
  const errors: CheckoutErrors = {};
  const email = details.email.trim();
  if (email.length > 254 || !/^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]+$/u.test(email)) {
    errors.email = "Bitte geben Sie eine gültige E-Mail-Adresse ein (höchstens 254 Zeichen).";
  }
  const addresses = { delivery: details.delivery, billing: details.billing };
  for (const [prefix, address] of Object.entries(addresses)) {
    if (!address) continue;
    for (const { name, max } of addressFields) {
      const value = address[name].trim();
      const key = `${prefix}.${name}`;
      if (name === "postalCode") {
        if (!/^[0-9]{5}$/.test(value)) errors[key] = "Bitte geben Sie eine fünfstellige deutsche Postleitzahl ein.";
      } else if (name !== "addressLine2" && !value) errors[key] = "Bitte füllen Sie dieses Feld aus.";
      else if (value.length > max || /\p{Cc}/u.test(value)) errors[key] = `Bitte geben Sie höchstens ${max} Zeichen ohne Steuerzeichen ein.`;
    }
    if (address.country.trim() !== "DE") errors[`${prefix}.country`] = "Als Land ist derzeit nur Deutschland verfügbar.";
  }
  return errors;
}
