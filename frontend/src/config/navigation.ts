export type NavigationEntry = Readonly<{
  label: string;
  href: `/${string}`;
  status: "available" | "planned";
}>;

export const storefrontRoutes = {
  home: { label: "Startseite", href: "/", status: "available" },
  products: { label: "Alle Produkte", href: "/produkte", status: "available" },
  categories: { label: "Kategorien", href: "/kategorien", status: "available" },
  newArrivals: { label: "Neuheiten", href: "/neuheiten", status: "planned" },
  bestsellers: { label: "Bestseller", href: "/bestseller", status: "planned" },
  offers: { label: "Angebote", href: "/angebote", status: "planned" },
  cart: { label: "Warenkorb", href: "/warenkorb", status: "available" },
  account: { label: "Mein Konto", href: "/konto", status: "available" },
  contact: { label: "Kontakt", href: "/kontakt", status: "planned" },
} as const satisfies Record<string, NavigationEntry>;

export const storefrontNavigation: readonly NavigationEntry[] = Object.values(storefrontRoutes);

export function categoryHref(slug: string): `/kategorien/${string}` {
  return `${storefrontRoutes.categories.href}/${encodeURIComponent(slug)}`;
}

export function productHref(slug: string): `/produkte/${string}` {
  return `${storefrontRoutes.products.href}/${encodeURIComponent(slug)}`;
}

export function getNavigationCurrent(pathname: string, href: NavigationEntry["href"]): "page" | "location" | undefined {
  if (pathname === href) return "page";
  if (href === storefrontRoutes.categories.href && pathname.startsWith(`${href}/`)) return "location";
}

export const legalRoutes = {
  imprint: { label: "Impressum", href: "/impressum", status: "planned" },
  privacy: { label: "Datenschutz", href: "/datenschutz", status: "planned" },
  terms: { label: "AGB", href: "/agb", status: "planned" },
  withdrawal: { label: "Widerrufsrecht", href: "/widerruf", status: "planned" },
  shippingPayment: { label: "Versand & Zahlung", href: "/versand-zahlung", status: "planned" },
} as const satisfies Record<string, NavigationEntry>;

export const legalNavigation: readonly NavigationEntry[] = Object.values(legalRoutes);
