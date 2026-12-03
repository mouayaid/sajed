export const storefrontText = {
  brandName: "SAJED",
  language: "de",
  description: "Entdecke praktische, stilvolle und erschwingliche Produkte für deinen Alltag bei SAJED.",

  hero: {
    heading: "Entdecke deinen Alltag neu.",
    discoverButton: "Jetzt entdecken",
    categoriesButton: "Unsere Kategorien",
  },

  sections: {
    categories: "Entdecke unsere Kategorien",
    newArrivals: "Neu bei SAJED",
    featuredProducts: "Für dich ausgewählt",
  },

  search: {
    placeholder: "Was suchst du?",
    name: "Produkte suchen",
    submit: "Suchen",
    unavailableMessage: "Die Suche ist noch nicht verfügbar.",
  },

  availability: {
    inStock: "Auf Lager",
    lowStock: "Nur noch wenige verfügbar",
    outOfStock: "Ausverkauft",
    unavailable: "Nicht verfügbar",
  },
  header: {
    account: "Mein Konto",
    cart: "Warenkorb (0 Artikel)",
    home: "Startseite",
    wordmark: "SAJED – Startseite",
    navigation: "Hauptnavigation",
    announcement: "Willkommen bei SAJED – Entdecke deinen Alltag neu.",
  },

  skipLink: "Zum Hauptinhalt springen",

  catalogue: {
    heading: "Alle Produkte",
    description: "Entdecke unser vielfältiges Sortiment und finde passende Produkte für deinen Alltag.",
    metaDescription: "Entdecke das vielfältige Produktsortiment von SAJED für Haushalt, Freizeit, Mode, Zubehör und deinen Alltag.",
    firstTitle: "Alle Produkte | SAJED",
    secondTitle: "Alle Produkte – Seite 2 | SAJED",
    breadcrumb: "Brotkrumennavigation",
    breadcrumbCurrent: "Produkte",
    total: "24 Produkte",
    pagination: "Seitennavigation",
    previous: "Zurück",
    next: "Weiter",
    firstPage: "Seite 1",
    secondPage: "Seite 2",
    firstProductOnSecondPage: "Induktive Ladestation",
    lastProductOnSecondPage: "Keramik-Tasse",
    keramikTassePrice: "Ab 12,90\u00a0€",
  },

  menu: {
    open: "Menü öffnen",
    close: "Menü schließen",
    title: "SAJED -Menü",
    navigation: "Shop-Navigation",
    products: "Alle Produkte",
    cart: "Warenkorb 0 Artikel",
  },

  footer: {
    discover: "Entdecken",
    service: "Kundenservice",
    legal: "Rechtliches",
    categories: "Kategorien auf der Startseite",
    newArrivals: "Neuheiten auf der Startseite",
    marketLabel: "Shopregion, Sprache und Währung",
    market: ["Deutschland", "Deutsch", "EUR"],
    plannedDiscover: ["Bestseller", "Angebote"],
    plannedService: ["Kontakt", "Mein Konto", "Warenkorb", "Versand & Zahlung"],
    plannedLegal: ["Impressum", "Datenschutz", "AGB", "Widerrufsrecht"],
  },

  categories: [
    "Haushalt & Wohnen",
    "Mode & Accessoires",
    "Elektronik & Zubehör",
    "Reise & Freizeit",
    "Büro & Schreibwaren",
    "Geschenke",
  ],

  products: {
    imagePlaceholder: "Kein Produktbild verfügbar",
    actions: {
      add: "In den Warenkorb",
      options: "Optionen auswählen",
      unavailable: "Nicht verfügbar",
    },
    newArrivals: [
      { name: "Schlüsselanhänger", price: "6,90\u00a0€", stock: "outOfStock", action: "unavailable" },
      { name: "Kaffee-Geschenkset", price: "27,90\u00a0€", stock: "inStock", action: "add" },
      { name: "Duftkerze", price: "11,90\u00a0€", stock: "lowStock", action: "options" },
      { name: "Geschenkbox", price: "29,90\u00a0€", stock: "inStock", action: "add" },
    ],
    featured: [
      { name: "Premium-Notizbuch", price: "12,90\u00a0€", stock: "inStock", action: "options" },
      { name: "City-Rucksack", price: "34,90\u00a0€", stock: "inStock", action: "options" },
      { name: "Bluetooth-Kopfhörer", price: "39,90\u00a0€", stock: "inStock", action: "add" },
      { name: "Canvas-Tasche", price: "14,90\u00a0€", stock: "inStock", action: "options" },
    ],
  },

  testData: {
    searchQuery: "Notebook",
  },
} as const;
