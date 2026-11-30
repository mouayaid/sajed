export type NavigationEntry = Readonly<{
  label: string;
  href: `/${string}`;
  status: "available" | "planned";
}>;

export const storefrontRoutes = {
  home: { label: "Startseite", href: "/", status: "available" },
  products: { label: "Alle Produkte", href: "/produkte", status: "planned" },
  categories: { label: "Kategorien", href: "/kategorien", status: "planned" },
  newArrivals: { label: "Neuheiten", href: "/neuheiten", status: "planned" },
  bestsellers: { label: "Bestseller", href: "/bestseller", status: "planned" },
  offers: { label: "Angebote", href: "/angebote", status: "planned" },
  cart: { label: "Warenkorb", href: "/warenkorb", status: "planned" },
  account: { label: "Mein Konto", href: "/konto", status: "planned" },
  contact: { label: "Kontakt", href: "/kontakt", status: "planned" },
} as const satisfies Record<string, NavigationEntry>;

export const storefrontNavigation: readonly NavigationEntry[] = Object.values(storefrontRoutes);

export const legalNavigation = [
  { label: "Impressum", href: "/impressum", status: "planned" },
  { label: "Datenschutz", href: "/datenschutz", status: "planned" },
  { label: "AGB", href: "/agb", status: "planned" },
  { label: "Widerrufsrecht", href: "/widerruf", status: "planned" },
  { label: "Versand & Zahlung", href: "/versand-zahlung", status: "planned" },
] as const satisfies readonly NavigationEntry[];
