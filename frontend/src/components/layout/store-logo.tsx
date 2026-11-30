import Link from "next/link";
import { storefrontRoutes } from "@/config/navigation";
import { storeConfig } from "@/config/store";

export function StoreLogo() {
  const { href, label } = storefrontRoutes.home;

  return (
    <Link
      href={href}
      aria-label={`${storeConfig.name} – ${label}`}
      className="inline-flex min-h-11 items-center rounded-sm font-sans text-2xl leading-none font-extrabold tracking-[0.16em] text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-3xl"
    >
      {storeConfig.name}
    </Link>
  );
}
