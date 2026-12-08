"use client";

import { ShoppingBag, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/cart-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { storefrontRoutes } from "@/config/navigation";
import { formatNumber } from "@/lib/format";

const actionClassName =
  "relative h-11 w-11 gap-2 px-0 text-muted-foreground disabled:opacity-100 lg:w-auto lg:px-3";

export function HeaderActions() {
  const { account, cart } = storefrontRoutes;
  const { quantity } = useCart();
  const pathname = usePathname();
  const formattedCount = formatNumber(quantity);

  return (
    <div className="flex items-center lg:gap-1">
      <Button type="button" variant="ghost" disabled aria-label={account.label} className={actionClassName}>
        <UserRound aria-hidden="true" className="size-5" />
        <span className="hidden lg:inline">{account.label}</span>
      </Button>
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
