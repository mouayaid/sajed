export type NavigationEntry = Readonly<{
  label: string;
  href: `/${string}`;
  status: "available" | "planned";
}>;

export const storefrontNavigation = [
  { label: "Startseite", href: "/", status: "available" },
  { label: "Alle Produkte", href: "/produkte", status: "planned" },
  { label: "Kategorien", href: "/kategorien", status: "planned" },
  { label: "Neuheiten", href: "/neuheiten", status: "planned" },
  { label: "Bestseller", href: "/bestseller", status: "planned" },
  { label: "Angebote", href: "/angebote", status: "planned" },
  { label: "Warenkorb", href: "/warenkorb", status: "planned" },
  { label: "Mein Konto", href: "/konto", status: "planned" },
  { label: "Kontakt", href: "/kontakt", status: "planned" },
] as const satisfies readonly NavigationEntry[];

export const legalNavigation = [
  { label: "Impressum", href: "/impressum", status: "planned" },
  { label: "Datenschutz", href: "/datenschutz", status: "planned" },
  { label: "AGB", href: "/agb", status: "planned" },
  { label: "Widerrufsrecht", href: "/widerruf", status: "planned" },
  { label: "Versand & Zahlung", href: "/versand-zahlung", status: "planned" },
] as const satisfies readonly NavigationEntry[];
