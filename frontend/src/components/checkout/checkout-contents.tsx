"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/cart/cart-provider";
import type { RemoteCart } from "@/components/cart/cart-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { storefrontRoutes } from "@/config/navigation";
import {
  addressFields, checkoutLoginPath, emptyAddress, validateCheckout,
  type AddressField, type CheckoutAddress, type CheckoutDetails, type CheckoutErrors,
} from "@/lib/checkout";
import { formatCurrency, formatNumber } from "@/lib/format";
import { clearOrderRecovery, getOrderRecovery, isOrderNumber, saveOrderRecovery } from "@/lib/orders";

type CheckoutSnapshot = {
  email: string | null;
  cart: RemoteCart;
  issues: { code: string; variantId: string | null }[];
  cartVersion?: string | null;
};

function cartValidationKey({ cart, issues }: CheckoutSnapshot) {
  return JSON.stringify([
    cart.customerId, cart.subtotalCents,
    cart.items.map(item => JSON.stringify([item.variantId, item.quantity, item.priceCents, item.subtotalCents, item.stock, item.availability])).sort(),
    issues.map(issue => JSON.stringify([issue.variantId, issue.code])).sort(),
  ]);
}

function validationKey(cart: CheckoutSnapshot, details: CheckoutDetails) {
  return JSON.stringify([cartValidationKey(cart), details.email, details.delivery, details.billing ?? null]);
}

const loadError = "Die Kasse ist momentan nicht erreichbar. Bitte versuchen Sie es erneut.";
const uncertainOrder = "Das Ergebnis der Bestellvorbereitung konnte nicht bestätigt werden. Suchen Sie Ihre Bestellung oder versuchen Sie es auf dieser Seite erneut.";
const cartLinkClass = "inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4";
const panelClass = "space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5";
const issueMessages: Record<string, string> = {
  unavailable: "Dieser Artikel ist nicht mehr verfügbar.",
  "out-of-stock": "Dieser Artikel ist ausverkauft.",
  "quantity-reduced": "Die gewählte Menge ist nicht mehr verfügbar.",
  "price-limit": "Der Preis für diese Menge kann nicht berechnet werden.",
};

export function CheckoutContents() {
  const { session } = useCart();
  return (
    <>
      <h1 className="text-3xl font-semibold text-primary sm:text-4xl">Kasse</h1>
      <Link className={cartLinkClass} href={storefrontRoutes.cart.href}>Zurück zum Warenkorb</Link>
      <CheckoutSession key={session.generation} />
      <noscript><p>Für die Kasse ist JavaScript erforderlich.</p></noscript>
    </>
  );
}

function CheckoutSession() {
  const { session, checkingSession, mode, remote, error: cartError, retry, getSnapshot, checkoutUnauthorized, expireSession } = useCart();
  const router = useRouter();
  const source = mode === "customer" && !cartError ? remote : null;
  const [result, setResult] = useState<{ source: RemoteCart; attempt: number; value?: CheckoutSnapshot }>();
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState<string | null>(null);
  const [delivery, setDelivery] = useState(emptyAddress);
  const [billing, setBilling] = useState(emptyAddress);
  const [separateBilling, setSeparateBilling] = useState(false);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [failure, setFailure] = useState<string>();
  const [validation, setValidation] = useState<{
    key: string; details: CheckoutDetails; usesDefaultEmail: boolean; cartVersion?: string | null;
  }>();
  const [pending, setPending] = useState<"validation" | "order" | "recovery">();
  const owner = session.kind === "authenticated" && session.account.roles.includes("Customer") ? session.account.customerId : null;
  const [recoveryKey, setRecoveryKey] = useState(() => owner ? getOrderRecovery(owner)?.key : undefined);
  const [existingOrder, setExistingOrder] = useState<string>();
  const [recoveryMessage, setRecoveryMessage] = useState<string>();
  const busy = pending !== undefined;
  const submitting = useRef<AbortController | null>(null);
  const editRevision = useRef(0);
  const current = (result?.source === source && result.attempt === attempt) ? result : undefined;
  const checkout = current?.value;
  const details = { email: email ?? checkout?.email ?? "", delivery, billing: separateBilling ? billing : undefined };
  const { generation } = session;
  const signedOut = session.kind === "guest" && !checkingSession;

  useEffect(() => {
    const current = getSnapshot();
    if (signedOut && current.session.generation === generation && !current.checkingSession) router.replace(checkoutLoginPath);
  }, [generation, getSnapshot, router, signedOut]);

  useEffect(() => {
    if (!source) return;
    const request = new AbortController();
    async function load(cart: RemoteCart) {
      try {
        const response = await fetch("/api/checkout", { cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]) });
        if (request.signal.aborted || getSnapshot().remote !== cart) return;
        if (response.status === 401) {
          checkoutUnauthorized(cart, generation);
          return;
        }
        if (!response.ok) throw new Error();
        const value: CheckoutSnapshot = await response.json();
        if (request.signal.aborted || getSnapshot().remote !== cart) return;
        if (value.cart.customerId !== cart.customerId) throw new Error("Checkout owner changed");
        setValidation(previous => {
          if (!previous) return;
          const refreshed = previous.usesDefaultEmail ? { ...previous.details, email: value.email ?? "" } : previous.details;
          return previous.key === validationKey(value, refreshed) ? previous : undefined;
        });
        setResult({ source: cart, attempt, value });
      } catch {
        if (!request.signal.aborted && getSnapshot().remote === cart) setResult({ source: cart, attempt });
      }
    }
    void load(source);
    return () => { request.abort(); submitting.current?.abort(); };
  }, [attempt, checkoutUnauthorized, generation, getSnapshot, source]);

  function invalidateDetails() {
    editRevision.current++;
    setFailure(undefined);
    setValidation(undefined);
  }

  function edit(field: string) {
    invalidateDetails();
    setErrors(previous => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !source || getSnapshot().remote !== source || !source.csrfToken || !checkout || checkout.issues.length) return;
    const invalid = validateCheckout(details);
    setErrors(invalid);
    setFailure(undefined);
    setValidation(undefined);
    if (Object.keys(invalid).length) return;

    const request = new AbortController();
    const submittedRevision = editRevision.current;
    const submitted = { key: validationKey(checkout, details), details, usesDefaultEmail: email === null };
    const responseIsCurrent = () => !request.signal.aborted && getSnapshot().remote === source;
    submitting.current = request;
    setPending("validation");
    try {
      const response = await fetch("/api/checkout/validate", {
        method: "POST", cache: "no-store", headers: { "content-type": "application/json", "x-csrf-token": source.csrfToken },
        body: JSON.stringify(details), signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      });
      if (!responseIsCurrent()) return;
      if (response.status === 401) {
        checkoutUnauthorized(source, generation);
        return;
      }
      if (editRevision.current !== submittedRevision) return;
      if (response.status === 403) {
        setResult({ source, attempt });
        return;
      }
      if (![200, 400, 409].includes(response.status)) throw new Error();
      const value = await response.json();
      if (!responseIsCurrent() || editRevision.current !== submittedRevision) return;
      if (response.status === 400) {
        if (value.code === "invalid_details") setErrors(value.errors);
        else setFailure("Die Angaben konnten nicht geprüft werden. Bitte versuchen Sie es erneut.");
        return;
      }
      const checked = value as CheckoutSnapshot;
      if (checked.cart.customerId !== source.customerId) {
        setResult({ source, attempt });
        return;
      }
      setResult({ source, attempt, value: checked });
      const displayed = submitted.usesDefaultEmail ? { ...details, email: checked.email ?? "" } : details;
      if (response.ok && checked.issues.length === 0 && submitted.key === validationKey(checked, displayed)) {
        setValidation({ ...submitted, cartVersion: checked.cartVersion });
      }
    } catch {
      if (responseIsCurrent() && editRevision.current === submittedRevision) setFailure(loadError);
    } finally {
      submitting.current = null;
      setPending(undefined);
    }
  }

  async function prepareOrder() {
    if (!owner || submitting.current || !source?.csrfToken || getSnapshot().remote !== source ||
      !checkout || checkout.issues.length || !validation?.cartVersion || validation.key !== validationKey(checkout, details)) return;
    const { cartVersion } = validation;
    const key = recoveryKey ?? getOrderRecovery(owner)?.key ?? crypto.randomUUID();
    if (getOrderRecovery(owner)?.key !== key) saveOrderRecovery(owner, key);
    setRecoveryKey(key);
    const request = new AbortController();
    const submittedRevision = editRevision.current;
    const isCurrent = () => !request.signal.aborted && getSnapshot().remote === source &&
      getSnapshot().session.generation === generation && !getSnapshot().checkingSession && editRevision.current === submittedRevision;
    submitting.current = request;
    setFailure(undefined);
    setRecoveryMessage(undefined);
    setPending("order");
    try {
      const response = await fetch("/api/orders", {
        method: "POST", cache: "no-store",
        headers: { "content-type": "application/json", "x-csrf-token": source.csrfToken,
          "idempotency-key": key, "x-expected-customer": owner },
        body: JSON.stringify({ ...details, cartVersion }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      });
      if (!isCurrent()) return;
      if (response.status === 401) {
        checkoutUnauthorized(source, generation);
        return;
      }
      const value = await response.json().catch(() => null);
      if (!isCurrent()) return;
      if (response.ok && typeof value?.orderNumber === "string" && isOrderNumber(value.orderNumber)) {
        clearOrderRecovery(owner, key);
        setRecoveryKey(undefined);
        router.push(`/bestellungen/${value.orderNumber}`);
        void retry();
        return;
      }
      if (response.status >= 500 || response.ok) {
        setFailure(uncertainOrder);
        return;
      }
      if (value?.code !== "idempotency_conflict") {
        clearOrderRecovery(owner, key);
        setRecoveryKey(undefined);
      }
      if (value?.code === "active_order" && typeof value.orderNumber === "string" && isOrderNumber(value.orderNumber)) {
        setExistingOrder(value.orderNumber);
      } else if (value?.code === "checkout_changed" || value?.code === "cart_invalid") {
        setValidation(undefined);
        setAttempt(previous => previous + 1);
      } else if (value?.code === "invalid_details" && value.errors) {
        setErrors(value.errors);
        setValidation(undefined);
        return;
      }
      setFailure(typeof value?.message === "string" ? value.message : "Die Bestellvorbereitung ist momentan nicht möglich.");
    } catch {
      if (isCurrent()) setFailure(uncertainOrder);
    } finally {
      submitting.current = null;
      setPending(undefined);
    }
  }

  async function recoverOrder() {
    if (!owner || !recoveryKey || submitting.current || getSnapshot().session.generation !== generation ||
      getSnapshot().checkingSession) return;
    const request = new AbortController();
    const key = recoveryKey;
    const isCurrent = () => !request.signal.aborted && getSnapshot().session.generation === generation && !getSnapshot().checkingSession;
    submitting.current = request;
    setPending("recovery");
    setRecoveryMessage(undefined);
    try {
      const response = await fetch("/api/orders/recovery", {
        cache: "no-store", headers: { "idempotency-key": key, "x-expected-customer": owner },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      });
      if (!isCurrent()) return;
      if (response.status === 401) { expireSession(generation); return; }
      if (response.status === 404) {
        setRecoveryMessage("Zu diesem Versuch wurde noch keine Bestellvorbereitung gefunden. Prüfen Sie Ihre Angaben und versuchen Sie es erneut.");
        return;
      }
      if (!response.ok) throw new Error();
      const value = await response.json();
      if (!isCurrent()) return;
      if (typeof value.orderNumber !== "string" || !isOrderNumber(value.orderNumber)) throw new Error();
      clearOrderRecovery(owner, key);
      setRecoveryKey(undefined);
      router.push(`/bestellungen/${value.orderNumber}`);
    } catch {
      if (isCurrent()) setRecoveryMessage("Die Bestellvorbereitung konnte gerade nicht gesucht werden. Bitte versuchen Sie es erneut.");
    } finally {
      submitting.current = null;
      setPending(undefined);
    }
  }

  const recoveryControls = owner && !checkingSession && (existingOrder || recoveryKey) && (
    <div className={panelClass}>
      {existingOrder && <Link href={`/bestellungen/${existingOrder}`} className={cartLinkClass}>Vorhandene Bestellvorbereitung öffnen</Link>}
      {recoveryKey && pending !== "order" && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void recoverOrder()}>
          {pending === "recovery" ? "Bestellung wird gesucht …" : "Bestellvorbereitung suchen"}
        </Button>
      )}
      {recoveryMessage && <p role="status">{recoveryMessage}</p>}
    </div>
  );

  if (signedOut) return <p role="status">Bitte <Link href={checkoutLoginPath} className={cartLinkClass}>melden Sie sich an</Link>, um zur Kasse zu gehen.</p>;
  if (cartError || (current && !checkout)) return (
    <>
    {recoveryControls}
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-destructive-text">{cartError ?? loadError}</p>
      <Button type="button" variant="outline" onClick={() => cartError ? void retry() : setAttempt(attempt + 1)}>Erneut versuchen</Button>
    </div>
    </>
  );
  if (!checkout) return <>{recoveryControls}<p role="status" className="text-muted-foreground">Kasse wird geladen …</p></>;

  const blocked = checkout.issues.length > 0;
  const validated = !blocked && validation?.key === validationKey(checkout, details);
  const showErrors = Object.keys(errors).some(key => separateBilling || !key.startsWith("billing."));
  return (
    <>
    {recoveryControls}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.6fr)] lg:items-start">
      {checkout.cart.items.length > 0 && (
        <form method="post" noValidate onSubmit={submit} className="min-w-0 space-y-4" aria-label="Ihre Angaben" aria-busy={busy}>
          <fieldset className={panelClass} disabled={busy}>
            <legend className="px-1 text-lg font-semibold text-primary">Kontakt</legend>
            <CheckoutField id="email" label="E-Mail-Adresse" autoComplete="email" type="email" maxLength={254} value={details.email}
              error={errors.email} onChange={value => { setEmail(value); edit("email"); }} />
          </fieldset>
          <AddressFields kind="delivery" address={delivery} errors={errors} disabled={busy} onChange={(field, value) => {
            setDelivery(previous => ({ ...previous, [field]: value })); edit(`delivery.${field}`);
          }} />
          <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium">
            <input type="checkbox" className="size-5 accent-primary" checked={separateBilling} disabled={busy} onChange={event => {
              setSeparateBilling(event.target.checked); invalidateDetails();
            }} />
            Abweichende Rechnungsadresse
          </label>
          {separateBilling && <AddressFields kind="billing" address={billing} errors={errors} disabled={busy} onChange={(field, value) => {
            setBilling(previous => ({ ...previous, [field]: value })); edit(`billing.${field}`);
          }} />}
          {showErrors && <p role="alert" className="text-sm text-destructive-text">Bitte korrigieren Sie die markierten Angaben.</p>}
          {failure && <p role="alert" className="text-sm text-destructive-text">{failure}</p>}
          {validated && <p role="status" className="text-sm text-primary">Ihre Angaben und Ihr Warenkorb wurden geprüft.{!recoveryKey && " Es wurde keine Bestellung aufgegeben."}</p>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={blocked || busy} className="min-h-11 w-full sm:w-auto">
              {pending === "validation" ? "Angaben werden geprüft …" : "Angaben prüfen"}
            </Button>
            {validated && validation?.cartVersion && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void prepareOrder()} className="min-h-11 w-full sm:w-auto">
                {pending === "order" ? "Bestellung wird vorbereitet …" : "Bestellung vorbereiten"}
              </Button>
            )}
          </div>
          {validated && validation?.cartVersion && (
            <p className="text-sm text-muted-foreground">Bei der Vorbereitung werden Artikel vorübergehend reserviert. Der Warenkorb bleibt erhalten. Eine Zahlung wird dadurch nicht ausgelöst.</p>
          )}
        </form>
      )}
      <section className={panelClass} aria-labelledby="checkout-summary">
        <h2 id="checkout-summary" className="text-xl font-semibold text-primary">Bestellübersicht</h2>
        {blocked && <p role="alert" className="text-sm text-destructive-text">{checkout.cart.items.length === 0 ? "Ihr Warenkorb ist leer." : "Bitte passen Sie Ihren Warenkorb an, bevor Sie fortfahren."}</p>}
        {checkout.cart.items.length > 0 && <>
          <ul className="divide-y divide-border" aria-label="Artikel in der Bestellübersicht">
            {checkout.cart.items.map(item => {
              const issue = checkout.issues.find(entry => entry.variantId === item.variantId);
              return <li key={item.variantId} className="space-y-1 py-3">
                <p className="font-medium wrap-anywhere">{item.name}</p>
                {item.options.length > 0 && <p className="text-sm text-muted-foreground">{item.options.map(({ name, value }) => `${name}: ${value}`).join(" · ")}</p>}
                <p className="text-sm">{formatNumber(item.quantity)} Stück{item.priceCents !== null && ` · ${formatCurrency(item.priceCents)} pro Stück`}</p>
                {issue && <p className="text-sm text-destructive-text">{issueMessages[issue.code] ?? "Dieser Artikel muss im Warenkorb geprüft werden."}</p>}
              </li>;
            })}
          </ul>
          <dl className="flex flex-wrap justify-between gap-2 border-y border-border py-3 font-semibold">
            <dt>{blocked ? "Zwischensumme verfügbarer Artikel" : "Zwischensumme"}</dt><dd>{formatCurrency(checkout.cart.subtotalCents)}</dd>
          </dl>
          <p className="text-sm text-muted-foreground">Versandkosten werden noch nicht berechnet. Zahlungen sind derzeit nicht möglich.</p>
        </>}
        {blocked && <Link className={cartLinkClass} href={storefrontRoutes.cart.href}>Zum Warenkorb</Link>}
      </section>
    </div>
    </>
  );
}

function AddressFields({ kind, address, errors, disabled, onChange }: {
  kind: "delivery" | "billing"; address: CheckoutAddress; errors: CheckoutErrors; disabled: boolean;
  onChange: (field: AddressField, value: string) => void;
}) {
  const autocomplete = kind === "delivery" ? "shipping" : "billing";
  return (
    <fieldset className={panelClass} disabled={disabled}>
      <legend className="px-1 text-lg font-semibold text-primary">{kind === "delivery" ? "Lieferadresse" : "Rechnungsadresse"}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {addressFields.map(field => (
          <CheckoutField key={field.name} id={`${kind}.${field.name}`} label={field.label} value={address[field.name]} maxLength={field.max}
            autoComplete={"autocomplete" in field ? `${autocomplete} ${field.autocomplete}` : undefined}
            inputMode={field.name === "postalCode" ? "numeric" : undefined} required={field.name !== "addressLine2"}
            error={errors[`${kind}.${field.name}`]} onChange={value => onChange(field.name, value)} />
        ))}
        <div className="space-y-1">
          <label htmlFor={`${kind}.country`} className="block text-sm font-medium">Land</label>
          <select id={`${kind}.country`} name={`${kind}.country`} autoComplete={`${autocomplete} country`} value={address.country}
            onChange={event => onChange("country", event.target.value)} aria-invalid={Boolean(errors[`${kind}.country`])}
            aria-describedby={errors[`${kind}.country`] ? `${kind}.country-error` : undefined}
            className="min-h-11 w-full rounded-lg border border-input bg-background px-2.5 text-base">
            <option value="DE">Deutschland</option>
          </select>
          {errors[`${kind}.country`] && <p id={`${kind}.country-error`} className="text-sm text-destructive-text">{errors[`${kind}.country`]}</p>}
        </div>
      </div>
    </fieldset>
  );
}

function CheckoutField({ id, label, error, required = true, onChange, ...props }: {
  id: string; label: string; error?: string; required?: boolean; onChange: (value: string) => void;
  value: string; maxLength: number; autoComplete?: string; type?: "email"; inputMode?: "numeric";
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <Input id={id} name={id} required={required} className="h-11" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
        onChange={event => onChange(event.target.value)} {...props} />
      {error && <p id={`${id}-error`} className="text-sm text-destructive-text">{error}</p>}
    </div>
  );
}
