"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatNumber } from "@/lib/format";
import { isOrderNumber, orderChangeKey, type OrderAddress, type OrderSummary } from "@/lib/orders";

type Result = { key: string } & ({ order: OrderSummary } | { error: "missing" | "unavailable" });
const linkClass = "inline-flex min-h-11 items-center text-primary underline underline-offset-4";
const panel = "min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5";
const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

export function OrderDetails({ orderNumber }: { orderNumber: string }) {
  const { session, checkingSession, getSnapshot, expireSession, retry } = useCart();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const [confirmKey, setConfirmKey] = useState<string>();
  const [cancellingKey, setCancellingKey] = useState<string>();
  const [cancelError, setCancelError] = useState<string>();
  const cancelRequest = useRef<AbortController | null>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const ownerId = session.kind === "authenticated" && session.account.roles.includes("Customer") ? session.account.customerId : null;
  const { generation } = session;
  const key = JSON.stringify([generation, orderNumber, attempt]);
  const ownerKey = JSON.stringify([generation, orderNumber]);
  const current = result?.key === key ? result : undefined;
  const reservation = current && "order" in current ? current.order.reservation : undefined;
  const cancelling = cancellingKey === key;
  const refresh = useCallback(() => {
    if (!cancelRequest.current) setAttempt(value => value + 1);
  }, []);

  useEffect(() => {
    if (!ownerId || !isOrderNumber(orderNumber) || checkingSession) return;
    const request = new AbortController();
    function isCurrent() {
      const snapshot = getSnapshot();
      return !request.signal.aborted && snapshot.session.generation === generation && !snapshot.checkingSession;
    }
    async function load(expectedCustomer: string) {
      try {
        const response = await fetch(`/api/orders/${orderNumber}`, {
          cache: "no-store", headers: { "x-expected-customer": expectedCustomer },
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
        });
        if (!isCurrent()) return;
        if (response.status === 401) {
          expireSession(generation);
          return;
        }
        if (response.status === 404 || response.status === 403) {
          setResult({ key, error: "missing" });
          return;
        }
        if (!response.ok) throw new Error("Order request failed");
        const order: OrderSummary = await response.json();
        if (isCurrent()) setResult({ key, order });
      } catch {
        if (isCurrent()) setResult({ key, error: "unavailable" });
      }
    }
    void load(ownerId);
    return () => {
      request.abort();
      cancelRequest.current?.abort();
      cancelRequest.current = null;
    };
  }, [checkingSession, expireSession, generation, getSnapshot, key, orderNumber, ownerId]);

  useEffect(() => {
    if (!ownerId || checkingSession || !isOrderNumber(orderNumber)) return;
    function refreshVisible() { if (document.visibilityState === "visible") refresh(); }
    function orderChanged(event: StorageEvent) { if (event.key === orderChangeKey) refresh(); }
    function restored(event: PageTransitionEvent) { if (event.persisted) refresh(); }
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("storage", orderChanged);
    window.addEventListener("pageshow", restored);
    return () => {
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("storage", orderChanged);
      window.removeEventListener("pageshow", restored);
    };
  }, [checkingSession, orderNumber, ownerId, refresh]);

  useEffect(() => {
    if (!reservation?.isReserved || !reservation.expiresAt) return;
    const delay = Date.parse(reservation.expiresAt) - Date.parse(reservation.serverTime);
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(refresh, Math.max(delay, 100));
    return () => window.clearTimeout(timer);
  }, [refresh, reservation]);
  useEffect(() => {
    if (confirmKey === key) confirmButton.current?.focus();
  }, [confirmKey, key]);

  async function cancelOrder() {
    if (!ownerId || !reservation?.canCancel || confirmKey !== key || cancelRequest.current ||
      getSnapshot().session.generation !== generation || getSnapshot().checkingSession) return;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
    cancelRequest.current = request;
    setCancellingKey(key);
    setCancelError(undefined);
    const isCurrent = () => !request.signal.aborted && getSnapshot().session.generation === generation && !getSnapshot().checkingSession;
    try {
      const cart = getSnapshot().remote;
      let token = cart?.customerId === ownerId ? cart.csrfToken : undefined;
      if (!token) {
        const csrf = await fetch("/api/auth/csrf", { cache: "no-store", signal });
        if (!csrf.ok) throw new Error();
        token = (await csrf.json()).token;
      }
      if (!token || !isCurrent()) return;
      const response = await fetch(`/api/orders/${orderNumber}/cancel`, {
        method: "POST", cache: "no-store", signal,
        headers: { "x-csrf-token": token, "x-expected-customer": ownerId },
      });
      if (!isCurrent()) return;
      if (response.status === 401) { expireSession(generation); return; }
      if (!response.ok) throw new Error();
      const order: OrderSummary = await response.json();
      if (!isCurrent()) return;
      setResult({ key, order });
      setConfirmKey(undefined);
      try { localStorage.setItem(orderChangeKey, crypto.randomUUID()); } catch { /* Refresh on visibility remains available. */ }
      void retry();
    } catch {
      if (isCurrent()) {
        setCancelError(ownerKey);
        setAttempt(value => value + 1);
      }
    } finally {
      if (cancelRequest.current === request) {
        cancelRequest.current = null;
      }
      if (!cancelRequest.current) setCancellingKey(value => value === key ? undefined : value);
    }
  }

  if (session.kind === "unknown" && session.failed) return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert">Die Anmeldung konnte gerade nicht geprüft werden.</p>
      <Button type="button" variant="outline" onClick={() => void retry()}>Erneut versuchen</Button>
    </div>
  );
  if (checkingSession || session.kind === "unknown") return <p role="status">Bestellung wird geladen …</p>;
  if (session.kind === "guest") return <p>Bitte <Link className={linkClass} href="/anmelden">melden Sie sich an</Link>, um Ihre Bestellung zu sehen.</p>;
  if (!ownerId || !isOrderNumber(orderNumber) || (current && "error" in current && current.error === "missing")) {
    return <p role="alert">Die Bestellung wurde nicht gefunden.</p>;
  }
  if (!current) return <p role="status">Bestellung wird geladen …</p>;
  if ("error" in current) return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert">Die Bestellung konnte gerade nicht geladen werden.</p>
      <Button type="button" variant="outline" onClick={refresh}>Erneut versuchen</Button>
    </div>
  );

  const { order } = current;
  return (
    <div className="space-y-5">
      <section aria-label="Bestellstatus" className={panel}>
        <h2 className="break-all text-xl font-semibold">{order.orderNumber}</h2>
        <p className="font-medium text-primary" role="status">
          {order.status === "pending_payment" ? "Zahlung ausstehend" :
            order.status === "expired" ? "Reservierung abgelaufen" : "Bestellung storniert"}
        </p>
        <p>Die Zahlung wurde noch nicht abgeschlossen.</p>
        {order.reservation.isReserved ? <p>Artikel vorübergehend reserviert.</p> :
          <p>Für diese Bestellung sind keine Artikel reserviert.</p>}
        {order.reservation.expiresAt && (
          <p>{order.reservation.isReserved ? "Reservierung gültig bis " : "Ursprüngliche Reservierungsfrist "}
            <time dateTime={order.reservation.expiresAt}>{dateFormat.format(new Date(order.reservation.expiresAt))} Uhr</time>
          </p>
        )}
        <p className="text-sm text-muted-foreground"><time dateTime={order.createdAt}>{dateFormat.format(new Date(order.createdAt))} Uhr</time></p>
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="order-items" className={panel}>
          <h2 id="order-items" className="text-xl font-semibold">Artikel</h2>
          <ul className="divide-y divide-border">
            {order.items.map(item => (
              <li key={item.position} className="space-y-1 py-3">
                <p className="font-medium wrap-anywhere">{item.productName}</p>
                {item.variantDescription && <p className="text-sm wrap-anywhere">{item.variantDescription}</p>}
                <p className="text-sm text-muted-foreground wrap-anywhere">Artikelnummer {item.sku}</p>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <p>{formatNumber(item.quantity)} Stück · {formatCurrency(item.unitPriceCents)} pro Stück</p>
                  <p className="font-medium"><span className="sr-only">Artikel-Zwischensumme </span>{formatCurrency(item.subtotalCents)}</p>
                </div>
              </li>
            ))}
          </ul>
          <dl className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 font-semibold">
            <dt>Warenzwischensumme</dt><dd>{formatCurrency(order.subtotalCents)}</dd>
          </dl>
        </section>
        <div className="grid content-start gap-5">
          <section aria-label="Kontakt" className={panel}>
            <h2 className="text-lg font-semibold">Kontakt</h2>
            <p className="wrap-anywhere">{order.contactEmail}</p>
          </section>
          <Address title="Lieferadresse" address={order.delivery} />
          <Address title="Rechnungsadresse" address={order.billing} />
        </div>
      </div>
      {cancelError === ownerKey && <p role="alert">Die Stornierung konnte nicht bestätigt werden. Prüfen Sie den angezeigten Bestellstatus.</p>}
      {order.reservation.canCancel && (
        <section aria-label="Bestellung stornieren" className={panel} aria-busy={cancelling}>
          {confirmKey === key ? (
            <>
              <p>Bestellung wirklich stornieren? Reservierte Artikel werden wieder freigegeben.</p>
              <div className="flex flex-wrap gap-3">
                <Button ref={confirmButton} type="button" variant="destructive" disabled={cancelling} onClick={() => void cancelOrder()}>
                  {cancelling ? "Bestellung wird storniert …" : "Stornierung bestätigen"}
                </Button>
                <Button type="button" variant="outline" disabled={cancelling} onClick={() => {
                  setConfirmKey(undefined);
                  requestAnimationFrame(() => cancelButton.current?.focus());
                }}>
                  Abbrechen
                </Button>
              </div>
            </>
          ) : <Button ref={cancelButton} type="button" variant="outline" onClick={() => setConfirmKey(key)}>Bestellung stornieren</Button>}
        </section>
      )}
      <Link href="/warenkorb" className={linkClass}>Zum Warenkorb</Link>
    </div>
  );
}

function Address({ title, address }: { title: string; address: OrderAddress }) {
  return (
    <section aria-label={title} className={panel}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <address className="not-italic wrap-anywhere">
        <p>{address.firstName} {address.lastName}</p>
        <p>{address.street} {address.houseNumber}</p>
        {address.addressLine2 && <p>{address.addressLine2}</p>}
        <p>{address.postalCode} {address.city}</p>
        <p>Deutschland</p>
      </address>
    </section>
  );
}
