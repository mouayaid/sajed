"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { Component, createRef, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cataloguePageHref, type CatalogueSearchParams } from "@/lib/catalogue-pagination";
import { catalogueSortLabels, formatPriceParam, normalizeCatalogueQuery, omitCatalogueParams, resetCatalogueFilters } from "@/lib/catalogue-query";
import { formatNumber } from "@/lib/format";
import type { CatalogSort } from "@/services/catalog.service";

const desktopQuery = "(min-width: 64rem)";

type FilterFormProps = {
  pathname: string;
  query: CatalogueSearchParams;
  categories: readonly { slug: string; name: string }[];
  categorySlugs: readonly string[];
  minPriceCents?: number;
  maxPriceCents?: number;
  inStockOnly: boolean;
};

function FallbackQueryFields({ query }: { query: CatalogueSearchParams }) {
  return Object.entries(query).flatMap(([name, value]) =>
    (typeof value === "string" ? [value] : value ?? []).map((item, index) => (
      <input key={`${name}-${index}`} type="hidden" name={name} value={item} />
    )),
  );
}

function FilterForm({
  pathname, query, categories, categorySlugs, minPriceCents, maxPriceCents, inStockOnly, onApply,
}: FilterFormProps & { onApply?: () => void }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const minInput = useRef<HTMLInputElement>(null);
  const maxInput = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const appliedFilters = JSON.stringify([pathname, [...categorySlugs].sort(), minPriceCents, maxPriceCents, inStockOnly]);
  const lastAppliedFilters = useRef(appliedFilters);
  const [priceErrors, setPriceErrors] = useState<ReturnType<typeof normalizeCatalogueQuery>["priceErrors"]>();
  const preserved = omitCatalogueParams(resetCatalogueFilters(query), ["page"]);
  const errorMessage = priceErrors?.reversed
    ? "Der Mindestpreis darf nicht höher als der Höchstpreis sein."
    : "Gib einen Betrag ab 0 € mit höchstens zwei Nachkommastellen ein.";

  useLayoutEffect(() => {
    if (lastAppliedFilters.current === appliedFilters) return;
    lastAppliedFilters.current = appliedFilters;
    if (form.current) HTMLFormElement.prototype.reset.call(form.current);
  }, [appliedFilters]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const { canonical, priceErrors: errors } = normalizeCatalogueQuery({
      ...preserved,
      category: fields.getAll("category").map(String),
      minPrice: String(fields.get("minPrice") ?? ""),
      maxPrice: String(fields.get("maxPrice") ?? ""),
      inStock: fields.has("inStock") ? "true" : undefined,
    }, categories.map(({ slug }) => slug));

    if (errors.min || errors.max) {
      setPriceErrors(errors);
      (errors.min ? minInput : maxInput).current?.focus();
      return;
    }

    setPriceErrors(undefined);
    onApply?.();
    router.push(cataloguePageHref(pathname, canonical, 1), { scroll: false });
  }

  return (
    <form ref={form} aria-label="Produktfilter" method="get" action={pathname} onSubmit={applyFilters}
      onReset={() => setPriceErrors(undefined)} className="min-w-0 space-y-5">
      <noscript><FallbackQueryFields query={preserved} /></noscript>
      {categories.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="mb-1 font-semibold text-primary">Kategorien</legend>
          {categories.map(({ slug, name }) => (
            <label key={slug} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-sm py-1.5 text-sm leading-snug wrap-anywhere">
              <input type="checkbox" name="category" value={slug} defaultChecked={categorySlugs.includes(slug)} className="size-4 shrink-0 accent-primary" />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      )}
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-1 font-semibold text-primary">Preis in Euro</legend>
        <label className="block space-y-1 text-sm">
          <span>Mindestpreis</span>
          <Input
            ref={minInput}
            name="minPrice"
            type="text"
            inputMode="decimal"
            defaultValue={minPriceCents === undefined ? "" : formatPriceParam(minPriceCents).replace(".", ",")}
            autoComplete="off"
            aria-invalid={priceErrors?.min || undefined}
            aria-describedby={priceErrors?.min ? errorId : undefined}
            onChange={() => setPriceErrors(undefined)}
            className="h-11 bg-background focus-visible:ring-ring"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Höchstpreis</span>
          <Input
            ref={maxInput}
            name="maxPrice"
            type="text"
            inputMode="decimal"
            defaultValue={maxPriceCents === undefined ? "" : formatPriceParam(maxPriceCents).replace(".", ",")}
            autoComplete="off"
            aria-invalid={priceErrors?.max || undefined}
            aria-describedby={priceErrors?.max ? errorId : undefined}
            onChange={() => setPriceErrors(undefined)}
            className="h-11 bg-background focus-visible:ring-ring"
          />
        </label>
        {priceErrors && <p id={errorId} role="alert" className="text-sm text-destructive-text">{errorMessage}</p>}
      </fieldset>
      <fieldset>
        <legend className="font-semibold text-primary">Verfügbarkeit</legend>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-sm text-sm">
          <input type="checkbox" name="inStock" value="true" defaultChecked={inStockOnly} className="size-4 shrink-0 accent-primary" />
          Nur auf Lager
        </label>
      </fieldset>
      <div className="flex flex-wrap gap-2 lg:flex-col">
        <Button type="submit" className="h-11 focus-visible:ring-ring">Filter anwenden</Button>
        <Link
          href={cataloguePageHref(pathname, preserved, 1)}
          prefetch={false}
          scroll={false}
          onClick={() => {
            if (form.current) HTMLFormElement.prototype.reset.call(form.current);
          }}
          onNavigate={onApply}
          className={buttonVariants({ variant: "outline", className: "h-11 text-primary focus-visible:ring-ring" })}
        >
          Filter zurücksetzen
        </Link>
      </div>
    </form>
  );
}

export function CatalogueFilterSidebar(props: FilterFormProps) {
  return (
    <aside aria-label="Filter" className="hidden self-start rounded-xl border border-border bg-card p-4 text-card-foreground lg:block [@media(scripting:none)]:block">
      <p className="mb-4 text-lg font-semibold text-primary">Filter</p>
      <FilterForm {...props} />
    </aside>
  );
}

export function CatalogueFilterDrawer({ activeCount, ...props }: FilterFormProps & { activeCount: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia(desktopQuery);
    function closeOnDesktop() {
      if (desktop.matches) setOpen(false);
    }
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button type="button" variant="outline" />}
        className="h-11 gap-2 bg-card px-3 text-primary focus-visible:ring-ring lg:hidden [@media(scripting:none)]:hidden"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Filter{activeCount > 0 && (
          <span className="min-w-5 rounded-full bg-primary px-1 text-center text-xs text-primary-foreground">
            <span className="sr-only">aktiv: </span>{formatNumber(activeCount)}
          </span>
        )}
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-modal="true"
        finalFocus={() => !window.matchMedia(desktopQuery).matches}
        className="gap-0 overflow-hidden bg-card text-card-foreground motion-reduce:transition-none data-[side=right]:h-dvh data-[side=right]:w-[min(360px,100vw)]"
      >
        <SheetHeader className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border px-5 py-2">
          <SheetTitle className="text-lg font-semibold text-primary">Filter</SheetTitle>
          <SheetClose
            render={<Button type="button" variant="ghost" size="icon" />}
            className="size-11 text-primary focus-visible:ring-ring"
            aria-label="Filter schließen"
          >
            <X aria-hidden="true" className="size-5" />
          </SheetClose>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <FilterForm {...props} onApply={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function CatalogueSortControl({ pathname, query, sort }: {
  pathname: string;
  query: CatalogueSearchParams;
  sort: CatalogSort;
}) {
  const router = useRouter();
  const select = useRef<HTMLSelectElement>(null);
  const lastSortQuery = useRef(query);
  const preserved = omitCatalogueParams(query, ["sort", "page"]);

  useLayoutEffect(() => {
    if (lastSortQuery.current === query) return;
    lastSortQuery.current = query;
    if (select.current) select.current.value = sort;
  }, [query, sort]);

  function applySort(value: string) {
    if (!Object.hasOwn(catalogueSortLabels, value)) return;
    router.push(cataloguePageHref(pathname, { ...preserved, sort: value === "newest" ? undefined : value }, 1), { scroll: false });
  }

  return (
    <form method="get" action={pathname} onSubmit={(event) => {
      event.preventDefault();
      if (select.current) applySort(select.current.value);
    }} className="min-w-0">
      <label className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-primary">
        Sortieren nach
        <select
          ref={select}
          name="sort"
          defaultValue={sort}
          onChange={(event) => applySort(event.currentTarget.value)}
          className="h-11 min-w-0 max-w-full rounded-lg border border-input bg-card px-2 text-base text-primary sm:text-sm"
        >
          {Object.entries(catalogueSortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <noscript>
        <FallbackQueryFields query={preserved} />
        <button type="submit" className="mt-2 min-h-11 rounded-lg border border-input px-3 text-sm">Sortierung anwenden</button>
      </noscript>
    </form>
  );
}

export type CatalogueFilterChip = { id: string; label: string; href: string };

type AppliedFiltersProps = { chips: readonly CatalogueFilterChip[]; emptyResetHref?: string };
type RemovedFocus = { element: Element; chipIndex: number } | null;

export class CatalogueAppliedFilters extends Component<AppliedFiltersProps, object, RemovedFocus> {
  private list = createRef<HTMLUListElement>();
  private reset = createRef<HTMLAnchorElement>();

  // Capture focus immediately before React changes the DOM, including history restoration.
  getSnapshotBeforeUpdate(): RemovedFocus {
    const element = document.activeElement;
    if (!element) return null;
    const links = this.list.current?.querySelectorAll("a") ?? [];
    const chipIndex = Array.from(links).findIndex((link) => link === element);
    return chipIndex >= 0 || element === this.reset.current ? { element, chipIndex } : null;
  }

  componentDidUpdate(_previousProps: AppliedFiltersProps, _previousState: object, removed: RemovedFocus) {
    if (!removed || removed.element.isConnected || document.activeElement !== document.body) return;
    const links = this.list.current?.querySelectorAll("a") ?? [];
    const target = links[Math.min(Math.max(removed.chipIndex, 0), links.length - 1)] ??
      this.list.current?.closest("section")?.querySelector<HTMLSelectElement>('select[name="sort"]');
    target?.focus();
  }

  render() {
    const { chips, emptyResetHref } = this.props;
    return (
      <>
        <ul ref={this.list} role="list" aria-label="Aktive Filter" hidden={!chips.length}
          className={chips.length ? "mb-4 flex flex-wrap items-center gap-2" : undefined}>
          {chips.map(({ id, label, href }) => (
            <li key={id} className="min-w-0 max-w-full">
              <Link
                href={href}
                prefetch={false}
                scroll={false}
                aria-label={`Filter entfernen: ${label}`}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground hover:bg-secondary/75"
              >
                <span className="min-w-0 wrap-anywhere">{label}</span>
                <X aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
        {emptyResetHref && (
          <div className="rounded-xl border border-border bg-card px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">Keine passenden Produkte gefunden.</p>
            <Link ref={this.reset} href={emptyResetHref} prefetch={false} scroll={false}
              className={buttonVariants({ variant: "link", className: "mt-1 h-11" })}>
              Filter zurücksetzen
            </Link>
          </div>
        )}
      </>
    );
  }
}
