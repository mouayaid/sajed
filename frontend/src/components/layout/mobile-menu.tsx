"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/cart-provider";
import { HeaderSearch } from "@/components/layout/header-search";
import {
  House, LayoutGrid, Mail, Menu, Package, ShoppingBag, Sparkles, Tag,
  TrendingUp, UserRound, X, type LucideIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { getNavigationCurrent, storefrontRoutes, type NavigationEntry } from "@/config/navigation";
import { storeConfig } from "@/config/store";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

// Match Tailwind's lg breakpoint used by the storefront header.
const desktopQuery = "(min-width: 64rem)";

type MenuItem = { route: NavigationEntry; icon: LucideIcon };

const primaryItems: readonly MenuItem[] = [
  { route: storefrontRoutes.home, icon: House },
  { route: storefrontRoutes.products, icon: Package },
  { route: storefrontRoutes.categories, icon: LayoutGrid },
  { route: storefrontRoutes.newArrivals, icon: Sparkles },
  { route: storefrontRoutes.bestsellers, icon: TrendingUp },
  { route: storefrontRoutes.offers, icon: Tag },
];

const customerItems: readonly MenuItem[] = [
  { route: storefrontRoutes.account, icon: UserRound },
  { route: storefrontRoutes.cart, icon: ShoppingBag },
  { route: storefrontRoutes.contact, icon: Mail },
];

const rowClassName = "h-11 w-full justify-start gap-3 px-3 text-left";

function MenuLinks({ items, pathname, cartCount, onNavigate }: {
  items: readonly MenuItem[];
  pathname: string;
  cartCount?: string;
  onNavigate: () => void;
}) {
  return (
    <ul className="space-y-1">
      {items.map(({ route, icon: Icon }) => {
        const current = getNavigationCurrent(pathname, route.href);
        const content = (
          <>
            <Icon aria-hidden="true" className="size-5" />
            <span className="flex-1">{route.label}</span>
            {route.href === storefrontRoutes.cart.href && (
              <span className="min-w-5 rounded-full bg-secondary px-1.5 text-center text-xs font-medium text-secondary-foreground tabular-nums">
                {cartCount}<span className="sr-only"> Artikel</span>
              </span>
            )}
          </>
        );

        return (
          <li key={route.href}>
            {route.status === "available" ? (
              <Link
                href={route.href}
                prefetch={route.href === storefrontRoutes.cart.href ? false : undefined}
                aria-current={current}
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  rowClassName,
                  "text-primary focus-visible:ring-ring",
                  current && "bg-secondary font-semibold hover:bg-secondary hover:text-primary",
                )}
                onNavigate={onNavigate}
              >
                {content}
              </Link>
            ) : (
              <Button type="button" variant="ghost" disabled className={cn(rowClassName, "text-muted-foreground disabled:opacity-100")}>
                {content}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MobileMenu({ wordmark }: { wordmark: ReactNode }) {
  const { quantity } = useCart();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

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

  function closeMenu() {
    setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button type="button" variant="ghost" size="icon" />}
        aria-label="Menü öffnen"
        className="size-11 justify-self-start text-primary focus-visible:ring-ring lg:hidden"
      >
        <Menu aria-hidden="true" className="size-5" />
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        aria-modal="true"
        finalFocus={() => !window.matchMedia(desktopQuery).matches}
        className="gap-0 overflow-hidden bg-card text-card-foreground shadow-none motion-reduce:transition-none data-[side=left]:h-dvh data-[side=left]:w-[min(340px,90vw)]"
      >
        <SheetHeader className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b border-border px-5 py-4">
          <SheetTitle>
            {wordmark}<span className="sr-only">-Menü</span>
          </SheetTitle>
          <SheetClose
            render={<Button type="button" variant="ghost" size="icon" />}
            aria-label="Menü schließen"
            className="size-11 text-primary focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="size-5" />
          </SheetClose>
          <SheetDescription className="col-span-full">{storeConfig.slogan}</SheetDescription>
        </SheetHeader>
        <nav aria-label="Shop-Navigation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <div className="mb-4 border-b border-border pb-4"><HeaderSearch /></div>
          <MenuLinks items={primaryItems} pathname={pathname} onNavigate={closeMenu} />
          <div className="mt-4 border-t border-border pt-4">
            <h3 className="mb-2 px-3 text-sm font-semibold text-primary">Mein Bereich</h3>
            <MenuLinks items={customerItems} pathname={pathname} cartCount={formatNumber(quantity)} onNavigate={closeMenu} />
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
