import { cacheLife } from "next/cache";
import Link from "next/link";
import { legalRoutes, storefrontRoutes, type NavigationEntry } from "@/config/navigation";
import { storeConfig } from "@/config/store";
import { Container } from "./container";
import { CurrentPageLink } from "./current-page-link";
import { StoreLogo } from "./store-logo";

type FooterEntry = NavigationEntry & { homeSection?: `#${string}` };

const footerGroups: readonly { id: string; title: string; entries: readonly FooterEntry[] }[] = [
  {
    id: "footer-discover",
    title: "Entdecken",
    entries: [
      storefrontRoutes.home,
      storefrontRoutes.products,
      storefrontRoutes.categories,
      { ...storefrontRoutes.newArrivals, homeSection: "#neuheiten" },
      storefrontRoutes.bestsellers,
      storefrontRoutes.offers,
    ],
  },
  {
    id: "footer-service",
    title: "Kundenservice",
    entries: [storefrontRoutes.contact, storefrontRoutes.account, storefrontRoutes.cart, legalRoutes.shippingPayment],
  },
  {
    id: "footer-legal",
    title: "Rechtliches",
    entries: [legalRoutes.imprint, legalRoutes.privacy, legalRoutes.terms, legalRoutes.withdrawal],
  },
];

const marketName = new Intl.DisplayNames(storeConfig.locale, { type: "region" }).of(storeConfig.market);
const languageName = new Intl.DisplayNames(storeConfig.locale, { type: "language" }).of(storeConfig.language);
const yearFormatter = new Intl.DateTimeFormat(storeConfig.locale, { year: "numeric", timeZone: storeConfig.timeZone });

async function getCopyrightYear() {
  "use cache";
  cacheLife("days");
  return yearFormatter.format(new Date());
}

function FooterDestination({ entry }: { entry: FooterEntry }) {
  const linkClassName = "inline-block rounded-sm py-1 underline decoration-primary-foreground/50 underline-offset-4 hover:decoration-primary-foreground";

  if (entry.status === "available") {
    return (
      <CurrentPageLink
        href={entry.href}
        prefetch={entry.href === storefrontRoutes.products.href || entry.href === storefrontRoutes.cart.href ? false : undefined}
        className={linkClassName}
      >
        {entry.label}
      </CurrentPageLink>
    );
  }

  if (entry.homeSection) {
    return (
      <Link href={`${storefrontRoutes.home.href}${entry.homeSection}`} className={linkClassName}>
        {entry.label}<span className="sr-only"> auf der Startseite</span>
      </Link>
    );
  }

  return (
    <span className="block py-1 text-primary-foreground/75">
      {entry.label}
      <span className="sr-only"> – in Vorbereitung</span>
    </span>
  );
}

export async function Footer() {
  const year = await getCopyrightYear();

  return (
    <footer className="bg-primary text-primary-foreground [--ring:var(--primary-foreground)]">
      <Container>
        <div className="grid grid-cols-2 gap-x-5 gap-y-6 py-7 sm:gap-8 sm:py-9 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] lg:gap-x-10 lg:py-10">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <StoreLogo appearance="inverse" />
            <p className="mt-1.5 text-sm font-semibold">{storeConfig.slogan}</p>
            <p className="mt-2 max-w-[30ch] text-sm leading-relaxed text-primary-foreground/85">
              {storeConfig.description}
            </p>
          </div>

          {footerGroups.map(({ id, title, entries }) => (
            <nav key={id} aria-labelledby={id} className="min-w-0 lg:pt-2">
              <h2 id={id} className="mb-1.5 text-sm font-semibold wrap-anywhere sm:text-base">{title}</h2>
              <ul role="list" className="text-sm leading-5 wrap-anywhere">
                {entries.map((entry) => (
                  <li key={entry.href}><FooterDestination entry={entry} /></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="border-t border-primary-foreground/20 py-4 text-xs leading-relaxed text-primary-foreground/80">
          <p className="mb-2">Weitere Seiten sind in Vorbereitung.</p>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <p>© {year} {storeConfig.name}</p>
            <ul role="list" aria-label="Shopregion, Sprache und Währung" className="flex flex-wrap gap-x-4 gap-y-1">
              <li>{marketName}</li>
              <li>{languageName}</li>
              <li>{storeConfig.currency}</li>
            </ul>
          </div>
        </div>
      </Container>
    </footer>
  );
}
