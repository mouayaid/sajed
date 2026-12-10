"use client";

import { createContext, useContext, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { availableOptionValues, initialProductSelection, resolveProductVariant, selectProductOption } from "@/lib/product-selection";
import { getProductMerchandise } from "@/lib/product-merchandise";
import { getActiveVariants, getProductAvailability, getVariantAvailability } from "@/lib/product-utils";
import type { Product, SelectedOptionValues } from "@/types/product";
import { ProductAvailability } from "./product-availability";
import { ProductGallery } from "./product-gallery";
import { ProductPrice } from "./product-price";

interface SelectionContext {
  product: Product;
  selection: SelectedOptionValues;
  setSelection: (selection: SelectedOptionValues) => void;
}

const ProductSelection = createContext<SelectionContext | null>(null);

export function ProductSelectionProvider({ product, children }: { product: Product; children: ReactNode }) {
  const [selection, setSelection] = useState(() => initialProductSelection(product));
  return <ProductSelection value={{ product, selection, setSelection }}>{children}</ProductSelection>;
}

function useProductSelection() {
  const context = useContext(ProductSelection);
  if (!context) throw new Error("ProductSelectionProvider is required.");
  return { ...context, variant: resolveProductVariant(context.product, context.selection) };
}

export function SelectedVariantGallery() {
  const { product, variant } = useProductSelection();
  return <ProductGallery key={variant?.id ?? product.id} product={product} preferredImageId={variant?.imageId} />;
}

export function ProductSpecifications() {
  const { product, variant } = useProductSelection();
  if (!product.attributes.length && !variant?.sku) return null;
  const rows = variant?.sku ? [...product.attributes, { name: "Artikelnummer", value: variant.sku }] : product.attributes;

  return (
    <section aria-labelledby="product-specifications" className="space-y-2">
      <h2 id="product-specifications" className="text-xl font-semibold text-primary">Produktdetails</h2>
      <dl className="divide-y divide-border rounded-xl border border-border bg-card px-4 sm:px-5">
        {rows.map(({ name, value }) => (
          <div key={name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 py-3 text-sm wrap-anywhere">
            <dt className="font-medium text-primary">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-base focus-visible:outline-2 focus-visible:outline-ring";

export function ProductPurchase() {
  const { product, selection, setSelection, variant } = useProductSelection();
  const { items, ready, remote, error, notice, retry, register, add, maximum } = useCart();
  const id = useId();
  const [quantity, setQuantity] = useState("1");
  const [feedback, setFeedback] = useState<{ owner: string | null; message: string }>();
  const owner = remote?.customerId ?? null;
  const message = ready && feedback?.owner === owner ? feedback.message : "";
  const hasSingleVariant = getActiveVariants(product).length === 1;
  const availability = variant ? getVariantAvailability(variant) : getProductAvailability(product);
  const inCart = items.find((item) => item.variantId === variant?.id)?.quantity ?? 0;
  const remaining = variant ? maximum(variant.id) - inCart : 0;
  const amount = Number(quantity);
  useEffect(() => { register(getProductMerchandise(product)); }, [product, register]);

  function quantityError(): string {
    if (!ready || !variant) return "";
    if (!quantity.trim()) return "Bitte geben Sie eine Menge ein.";
    if (quantity.startsWith("-")) return "Die Menge darf nicht negativ sein.";
    if (/^\d+\.\d+$/.test(quantity)) return "Bitte geben Sie eine ganze Stückzahl ein.";
    if (!/^\d+$/.test(quantity)) return "Bitte geben Sie eine positive ganze Zahl ein.";
    if (!Number.isSafeInteger(amount) || amount < 1) return "Die Menge muss mindestens 1 sein.";
    if (amount > remaining) return remaining > 0
      ? `Bitte geben Sie höchstens ${formatNumber(remaining)} Stück ein.`
      : "Diese Variante kann derzeit nicht hinzugefügt werden.";
    return "";
  }

  const quantityMessage = quantityError();
  const quantityValid = ready && Boolean(variant) && !quantityMessage;
  const quantityErrorId = `${id}-quantity-error`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variant || !quantityValid || !ready) {
      setFeedback({ owner, message: quantityMessage || "Bitte wählen Sie eine Variante." });
      return;
    }

    const count = await add(variant.id, amount);
    setFeedback({ owner, message: count === null
      ? "Der Artikel konnte nicht hinzugefügt werden."
      : `In den Warenkorb gelegt. ${formatNumber(count)} Artikel im Warenkorb.` });
    if (count !== null) setQuantity("1");
  }

  return (
    <section aria-label="Auswahl und Kauf" className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div aria-live="polite" className="space-y-2">
        <ProductPrice product={product} variant={variant} className="text-2xl sm:text-2xl" />
        <ProductAvailability availability={availability} className="text-sm/5" />
      </div>
      <form onSubmit={submit} className="space-y-3">
        {product.options.length > 0 && (
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Produktvariante</legend>
            {product.options.map((option, index) => {
              const field = `${id}-${option.id}`;
              const available = availableOptionValues(product, selection, index);
              return (
                <div key={option.id} className="min-w-0 space-y-1">
                  <label htmlFor={field} className="block text-sm font-medium text-primary">{option.name}</label>
                  <select
                    id={field}
                    className={fieldClass}
                    value={selection[option.id] ?? ""}
                    disabled={!ready || hasSingleVariant}
                    onChange={(event) => {
                      setSelection(selectProductOption(product, selection, option.id, event.target.value));
                      setQuantity("1");
                      setFeedback(undefined);
                    }}
                  >
                    <option value="">Bitte wählen</option>
                    {option.values.map(({ id, label }) => (
                      <option key={id} value={id} disabled={!available.has(id)}>
                        {label}{!available.has(id) && " – nicht verfügbar"}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </fieldset>
        )}
        {!variant && product.options.length > 0 && availability !== "unavailable" && (
          <p className="text-sm text-muted-foreground">Bitte wählen Sie eine Variante.</p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-24 space-y-1">
            <label htmlFor={`${id}-quantity`} className="block text-sm font-medium text-primary">Menge</label>
            <input
              id={`${id}-quantity`}
              type="number"
              inputMode="numeric"
              min="1"
              max={Math.max(1, remaining)}
              required
              value={quantity}
              disabled={!ready || remaining < 1}
              onChange={(event) => setQuantity(event.target.value)}
              aria-invalid={Boolean(quantityMessage)}
              aria-describedby={variant && ready ? `${id}-availability ${quantityErrorId}` : undefined}
              className={fieldClass}
            />
          </div>
          <Button type="submit" disabled={!ready} aria-disabled={!quantityValid} className="min-h-11 aria-disabled:opacity-50 forced-colors:focus-visible:outline-2">In den Warenkorb</Button>
        </div>
        {variant && ready && (
          <p id={`${id}-availability`} className="text-sm text-muted-foreground">
            {remaining > 0 ? `Noch ${formatNumber(remaining)} für Ihren Warenkorb verfügbar.`
              : inCart > 0 ? "Die verfügbare Menge liegt bereits im Warenkorb."
                : "Diese Variante kann derzeit nicht hinzugefügt werden."}
          </p>
        )}
        <p id={quantityErrorId} role="alert" aria-live="polite" className="min-h-5 text-sm text-destructive-text">{quantityMessage}</p>
        <p role="status" aria-atomic="true" className="min-h-5 text-sm font-medium text-primary">{message}</p>
        <noscript><p className="text-sm text-muted-foreground">Für die Auswahl und den Warenkorb ist JavaScript erforderlich.</p></noscript>
      </form>
      {error && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive-text">{error}</p><Button type="button" variant="outline" onClick={() => void retry()}>Erneut versuchen</Button></div>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    </section>
  );
}
