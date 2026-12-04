import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cataloguePageHref, type CatalogueSearchParams } from "@/lib/catalogue-pagination";
import { formatNumber } from "@/lib/format";

const paginationLink = buttonVariants({
  variant: "outline",
  className: "h-11 min-w-11 border-primary/50 bg-card px-2 text-primary focus-visible:ring-ring motion-reduce:transition-none motion-reduce:active:translate-y-0",
});

export function CataloguePagination({ pathname, page, totalPages, searchParams }: {
  pathname: string;
  page: number;
  totalPages: number;
  searchParams: CatalogueSearchParams;
}) {
  if (totalPages <= 1) return null;

  const firstVisiblePage = Math.max(1, page - 1);
  const lastVisiblePage = Math.min(totalPages, page + 1);
  const visiblePages = Array.from({ length: lastVisiblePage - firstVisiblePage + 1 }, (_, index) => firstVisiblePage + index);

  return (
    <nav aria-label="Seitennavigation" className="mt-7 border-t border-border pt-5 sm:mt-9 sm:pt-6">
      <ul role="list" className="flex flex-wrap items-center justify-center gap-2">
        {page > 1 && (
          <li>
            <Link href={cataloguePageHref(pathname, searchParams, page - 1)} rel="prev" prefetch={false} className={paginationLink}>
              <ChevronLeft aria-hidden="true" className="size-4" /> Zurück
            </Link>
          </li>
        )}
        {visiblePages.map((number) => (
          <li key={number}>
            {number === page ? (
              <span aria-current="page" className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-primary px-2 text-sm font-semibold text-primary-foreground">
                <span className="sr-only">Seite </span>{formatNumber(number)}
              </span>
            ) : (
              <Link href={cataloguePageHref(pathname, searchParams, number)} prefetch={false} className={paginationLink}>
                <span className="sr-only">Seite </span>{formatNumber(number)}
              </Link>
            )}
          </li>
        ))}
        {page < totalPages && (
          <li>
            <Link href={cataloguePageHref(pathname, searchParams, page + 1)} rel="next" prefetch={false} className={paginationLink}>
              Weiter <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
