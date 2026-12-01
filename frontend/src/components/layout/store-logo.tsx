import Link from "next/link";
import { storefrontRoutes } from "@/config/navigation";
import { storeConfig } from "@/config/store";
import { cn } from "@/lib/utils";

const wordmarkClassName = "inline-flex min-h-11 items-center font-sans text-2xl leading-none font-extrabold tracking-[0.16em] sm:text-3xl";

type StoreLogoProps = {
  linked?: boolean;
  appearance?: "default" | "inverse";
};

export function StoreLogo({ linked = true, appearance = "default" }: StoreLogoProps) {
  const { href, label } = storefrontRoutes.home;
  const inverse = appearance === "inverse";
  const className = cn(wordmarkClassName, inverse ? "text-primary-foreground" : "text-primary");

  if (!linked) return <span className={className}>{storeConfig.name}</span>;

  return (
    <Link
      href={href}
      aria-label={`${storeConfig.name} – ${label}`}
      className={cn(
        className,
        "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2",
        inverse ? "[--ring:var(--primary-foreground)]" : "focus-visible:outline-ring",
      )}
    >
      {storeConfig.name}
    </Link>
  );
}
