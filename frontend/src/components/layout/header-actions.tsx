import { ShoppingBag, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { storefrontRoutes } from "@/config/navigation";
import { formatNumber } from "@/lib/format";

const actionClassName =
  "relative h-11 w-11 gap-2 px-0 text-muted-foreground disabled:opacity-100 lg:w-auto lg:px-3";

export function HeaderActions({ cartCount = 0 }: { cartCount?: number }) {
  const { account, cart } = storefrontRoutes;
  const formattedCount = formatNumber(cartCount);

  return (
    <div className="flex items-center lg:gap-1">
      <Button type="button" variant="ghost" disabled aria-label={account.label} className={actionClassName}>
        <UserRound aria-hidden="true" className="size-5" />
        <span className="hidden lg:inline">{account.label}</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled
        aria-label={`${cart.label} (${formattedCount} Artikel)`}
        className={actionClassName}
      >
        <ShoppingBag aria-hidden="true" className="size-5" />
        <span className="hidden lg:inline">{cart.label}</span>
        <span
          aria-hidden="true"
          className="absolute top-0 right-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums lg:static"
        >
          {formattedCount}
        </span>
      </Button>
    </div>
  );
}
