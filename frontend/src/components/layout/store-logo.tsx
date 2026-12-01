import Link from "next/link";
import { storefrontRoutes } from "@/config/navigation";
import { storeConfig } from "@/config/store";
import { cn } from "@/lib/utils";

const wordmarkClassName = "inline-flex min-h-11 items-center font-sans text-2xl leading-none font-extrabold tracking-[0.16em] text-primary sm:text-3xl";

export function StoreLogo({ linked = true }: { linked?: boolean }) {
  const { href, label } = storefrontRoutes.home;

  if (!linked) return <span className={wordmarkClassName}>{storeConfig.name}</span>;

  return (
    <Link
      href={href}
      aria-label={`${storeConfig.name} – ${label}`}
      className={cn(wordmarkClassName, "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
    >
      {storeConfig.name}
    </Link>
  );
}
