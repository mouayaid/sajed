import { Menu } from "lucide-react";
import { Container } from "@/components/layout/container";
import { CurrentPageLink } from "@/components/layout/current-page-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { storefrontRoutes, type NavigationEntry } from "@/config/navigation";
import { cn } from "@/lib/utils";

const desktopEntries: readonly NavigationEntry[] = [
  storefrontRoutes.categories,
  storefrontRoutes.home,
  storefrontRoutes.products,
  storefrontRoutes.newArrivals,
  storefrontRoutes.bestsellers,
  storefrontRoutes.offers,
];

export function MainNavigation() {
  return (
    <nav aria-label="Hauptnavigation" className="hidden border-t border-border lg:block">
      <Container>
        <ul className="flex items-center gap-2 py-2">
          {desktopEntries.map((entry) => {
            const isCategories = entry.href === storefrontRoutes.categories.href;
            const variant = isCategories ? "default" : "ghost";
            const className = isCategories
              ? "h-11 gap-2 px-4"
              : "h-11 px-3 text-primary disabled:text-muted-foreground disabled:opacity-100";
            const content = (
              <>
                {isCategories && <Menu aria-hidden="true" className="size-5" />}
                {entry.label}
              </>
            );

            return (
              <li key={entry.href}>
                {entry.status === "available" ? (
                  <CurrentPageLink
                    href={entry.href}
                    className={cn(
                      buttonVariants({ variant }), className,
                      "focus-visible:ring-ring",
                      isCategories
                        ? "aria-[current]:ring-2 aria-[current]:ring-primary/50 aria-[current]:ring-offset-2"
                        : "aria-[current=page]:bg-secondary aria-[current=page]:font-semibold",
                    )}
                  >
                    {content}
                  </CurrentPageLink>
                ) : (
                  <Button type="button" variant={variant} className={className} disabled>
                    {content}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </nav>
  );
}
