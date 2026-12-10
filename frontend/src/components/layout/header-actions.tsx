"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/cart-provider";
import { buttonVariants } from "@/components/ui/button";
import { AccountControl } from "@/components/auth/account-control";
import { storefrontRoutes } from "@/config/navigation";
import { formatNumber } from "@/lib/format";

const actionClassName =
  "relative h-11 w-11 gap-2 px-0 text-muted-foreground disabled:opacity-100 lg:w-auto lg:px-3";

export function HeaderActions() {
  const { cart } = storefrontRoutes;
  const { quantity } = useCart();
  const pathname = usePathname();
  const formattedCount = formatNumber(quantity);

  return (
    <div className="flex items-center lg:gap-1">
      <AccountControl />
      <Link
        href={cart.href}
        prefetch={false}
        aria-current={pathname === cart.href ? "page" : undefined}
        aria-label={`${cart.label} (${formattedCount} Artikel)`}
        className={buttonVariants({ variant: "ghost", className: `${actionClassName} forced-colors:focus-visible:outline-2` })}
      >
        <ShoppingBag aria-hidden="true" className="size-5" />
        <span className="hidden lg:inline">{cart.label}</span>
        <span
          aria-hidden="true"
          className="absolute top-0 right-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums lg:static"
        >
          {formattedCount}
        </span>
      </Link>
    </div>
  );
}

export function CartSyncNotice() {
  const pathname = usePathname();
  const { notice, error } = useCart();
  if (pathname === storefrontRoutes.cart.href || pathname.startsWith(`${storefrontRoutes.products.href}/`)) return null;
  return <>
    {notice && <p role="status" className="mx-auto max-w-screen-xl px-4 pb-2 text-sm text-primary">{notice}</p>}
    {error && <p role="alert" className="mx-auto max-w-screen-xl px-4 pb-2 text-sm text-destructive-text">{error} <Link href={storefrontRoutes.cart.href} className="underline">Zum Warenkorb</Link></p>}
  </>;
}
