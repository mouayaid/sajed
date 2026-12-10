"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { ProductImageFrame } from "@/components/products/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { productHref, storefrontRoutes } from "@/config/navigation";
import { formatCurrency, formatNumber } from "@/lib/format";
import { useCart } from "./cart-provider";
import type { CartMerchandise } from "@/lib/cart";

const continueLinkClass = "inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-primary underline underline-offset-4";
const lineMessages = {
  "out-of-stock": "Dieser Artikel ist ausverkauft.",
  unavailable: "Dieser Artikel ist nicht mehr verfügbar.",
  "price-limit": "Diese Menge kann mit dem aktuellen Preis nicht berechnet werden.",
};

export function CartContents({ catalogue }: { catalogue: readonly CartMerchandise[] }) {
  const { items, inventory, ready, persistent, remote, error, notice, retry, maximum, subtotalCents, register, changeQuantity, remove, clear } = useCart();
  const heading = useRef<HTMLHeadingElement>(null);
  const selectedRemoveButtons = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<string | null>(null);
  const [feedback, setFeedback] = useState<{ owner: string | null; message: string }>();
  const owner = remote?.customerId ?? null;
  const message = ready && feedback?.owner === owner ? feedback.message : "";

  useEffect(() => { register(catalogue, true); }, [catalogue, register]);

  useEffect(() => {
    if (pendingFocus.current === null) return;
    (selectedRemoveButtons.current.get(pendingFocus.current) ?? heading.current)?.focus();
    pendingFocus.current = null;
  }, [items]);

  async function updateQuantity(variantId: string, quantity: number, expected: number) {
    const result = await changeQuantity(variantId, quantity, expected);
    setFeedback({ owner, message: result === null ? "Die Menge konnte nicht geändert werden." : `Menge geändert. Jetzt ${formatNumber(quantity)} Stück.` });
  }

  async function removeLine(variantId: string, index: number) {
    pendingFocus.current = (items[index + 1] ?? items[index - 1])?.variantId ?? "";
    const count = await remove(variantId);
    if (count === null) pendingFocus.current = null;
    setFeedback({ owner, message: count === null ? "Der Artikel konnte nicht entfernt werden." : `Artikel entfernt. ${formatNumber(count)} Artikel im Warenkorb.` });
  }

  async function clearCart() {
    pendingFocus.current = "";
    const result = await clear();
    if (result === null) pendingFocus.current = null;
    setFeedback({ owner, message: result === null ? "Der Warenkorb konnte nicht geleert werden." : "Warenkorb geleert." });
  }

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="mt-4 w-fit rounded-sm text-3xl font-semibold text-primary sm:text-4xl">Warenkorb</h1>
      {!persistent && <p className="mt-4 rounded-lg border border-border bg-card p-3 text-sm">Ihr Browser speichert den Warenkorb momentan nicht. Er bleibt bis zum nächsten Neuladen in diesem Tab verfügbar.</p>}
      {error && <div className="mt-4 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive-text">{error}</p><Button type="button" variant="outline" onClick={() => void retry()}>Erneut versuchen</Button></div>}
      {notice && <p role="status" className="mt-4 text-sm text-primary">{notice}</p>}
      <p role="status" aria-atomic="true" className="mb-2 min-h-5 pt-2 text-sm font-medium text-primary">{message}</p>
      {!ready ? (
        <>
          {!error && <p className="text-muted-foreground">Warenkorb wird geladen …</p>}
          <noscript><p className="mb-3">Für den Warenkorb ist JavaScript erforderlich.</p></noscript>
          <Link href={storefrontRoutes.products.href} className={continueLinkClass}>Weiter einkaufen</Link>
        </>
      ) : !items.length ? (
        <div className="grid justify-items-center gap-3 rounded-xl border border-border bg-card px-4 py-12 text-center sm:py-16">
          <ShoppingBag aria-hidden="true" className="size-9 text-primary" strokeWidth={1.5} />
          <h2 className="text-xl font-semibold text-primary">Ihr Warenkorb ist leer</h2>
          <Link href={storefrontRoutes.products.href} className={buttonVariants({ className: "min-h-11" })}>Weiter einkaufen</Link>
        </div>
      ) : (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.42fr)] lg:items-start">
          <div className="min-w-0 space-y-3">
            <ul role="list" aria-label="Artikel im Warenkorb" className="space-y-3">
              {items.map((item, index) => {
                const line = remote?.items.find(entry => entry.variantId === item.variantId);
                const product = line ?? inventory.get(item.variantId);
                if (!product) return null;
                const optionText = product.options.map(({ name, value }) => `${name} ${value}`).join(", ");
                const label = optionText ? `${product.name}, ${optionText}` : product.name;
                const limit = maximum(item.variantId);
                const canDecrease = item.quantity > 1 && limit > 0;
                const canIncrease = item.quantity < limit;
                const lineSubtotal = line ? line.subtotalCents : item.quantity * (product.priceCents ?? 0);
                const availability = line?.availability;
                const availabilityMessage = availability === "quantity-reduced" ? `Nur noch ${formatNumber(product.stock)} Stück verfügbar. Bitte passen Sie die Menge an.`
                  : availability && availability !== "available" ? lineMessages[availability] : null;
                return (
                  <li key={item.variantId} className="grid min-w-0 grid-cols-[4rem_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-x-4 sm:p-4">
                    <ProductImageFrame image={product.image} sizes="(min-width: 640px) 96px, 64px" className="w-full rounded-lg" decorative />
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-semibold wrap-anywhere text-primary">
                        {product.slug ? <Link href={productHref(product.slug)} prefetch={false} className="inline-flex min-h-11 items-center rounded-sm underline decoration-primary/45 underline-offset-4">{product.name}</Link> : product.name}
                      </h2>
                      {product.options.length > 0 && (
                        <dl className="space-y-0.5 text-sm wrap-anywhere text-muted-foreground">
                          {product.options.map(({ name, value }) => <div key={name}><dt className="inline font-medium">{name}</dt>{" "}<dd className="inline">{value}</dd></div>)}
                        </dl>
                      )}
                      {product.priceCents !== null && <p className="text-sm text-muted-foreground">{formatCurrency(product.priceCents)} pro Stück</p>}
                      {availabilityMessage && <p className="text-sm text-destructive-text">{availabilityMessage}</p>}
                    </div>
                    <div className="col-span-full flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:col-span-1 sm:flex-col sm:items-end">
                      {lineSubtotal !== null && <p className="font-semibold text-primary tabular-nums"><span className="sr-only">Artikel-Zwischensumme </span>{formatCurrency(lineSubtotal)}</p>}
                      <div role="group" aria-label={`Menge für ${label}`} className="flex items-center gap-1">
                        <Button type="button" variant="outline" size="icon" className="size-11 aria-disabled:opacity-50 forced-colors:focus-visible:outline-2" aria-label={`Menge verringern für ${label}`} aria-disabled={!canDecrease} onClick={() => {
                          if (canDecrease) void updateQuantity(item.variantId, Math.min(item.quantity - 1, limit), item.quantity);
                        }}>
                          <Minus aria-hidden="true" />
                        </Button>
                        <span className="min-w-8 text-center text-sm tabular-nums">{formatNumber(item.quantity)}</span>
                        <Button type="button" variant="outline" size="icon" className="size-11 aria-disabled:opacity-50 forced-colors:focus-visible:outline-2" aria-label={`Menge erhöhen für ${label}`} aria-disabled={!canIncrease} onClick={() => {
                          if (canIncrease) void updateQuantity(item.variantId, item.quantity + 1, item.quantity);
                        }}>
                          <Plus aria-hidden="true" />
                        </Button>
                      </div>
                      <Button
                        ref={(button) => {
                          if (button) selectedRemoveButtons.current.set(item.variantId, button);
                          else selectedRemoveButtons.current.delete(item.variantId);
                        }}
                        type="button"
                        variant="ghost"
                        className="min-h-11 text-destructive-text forced-colors:focus-visible:outline-2"
                        aria-label={`${label} entfernen`}
                        onClick={() => removeLine(item.variantId, index)}
                      >
                        Entfernen
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={storefrontRoutes.products.href} className={continueLinkClass}>Weiter einkaufen</Link>
              <Button type="button" variant="ghost" className="min-h-11 text-destructive-text forced-colors:focus-visible:outline-2" onClick={clearCart}>Warenkorb leeren</Button>
            </div>
          </div>
          <section aria-labelledby="cart-summary" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 id="cart-summary" className="text-xl font-semibold text-primary">Zusammenfassung</h2>
            <dl className="flex flex-wrap justify-between gap-2 border-y border-border py-3 font-semibold text-primary">
              <dt>Zwischensumme</dt><dd className="tabular-nums">{formatCurrency(subtotalCents)}</dd>
            </dl>
            {remote?.items.some(item => item.subtotalCents === null) && <p className="text-sm text-muted-foreground">Die Zwischensumme enthält nur verfügbare Artikel in der verfügbaren Menge.</p>}
            <Button type="button" className="min-h-11 w-full" disabled>Zur Kasse</Button>
            <p className="text-sm text-muted-foreground">Bestellungen sind derzeit nicht möglich.</p>
          </section>
        </div>
      )}
    </>
  );
}
