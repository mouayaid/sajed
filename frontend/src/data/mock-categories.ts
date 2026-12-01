import type { Category } from "../types/category";

// Development mock data. Category IDs are independent of labels and slugs.
export const mockCategoryIds = {
  home: "cat_001",
  fashion: "cat_002",
  electronics: "cat_003",
  travel: "cat_004",
  office: "cat_005",
  gifts: "cat_006",
} as const;

export const mockCategories: readonly Category[] = [
  {
    id: mockCategoryIds.home,
    name: "Haushalt & Wohnen",
    slug: "haushalt-wohnen",
    description: "Schöne und praktische Dinge für dein Zuhause.",
    displayOrder: 1,
    isActive: true,
  },
  {
    id: mockCategoryIds.fashion,
    name: "Mode & Accessoires",
    slug: "mode-accessoires",
    description: "Taschen und Accessoires für deinen persönlichen Stil.",
    displayOrder: 2,
    isActive: true,
  },
  {
    id: mockCategoryIds.electronics,
    name: "Elektronik & Zubehör",
    slug: "elektronik-zubehoer",
    description: "Kabel, Halterungen und Zubehör für deine Geräte.",
    displayOrder: 3,
    isActive: true,
  },
  {
    id: mockCategoryIds.travel,
    name: "Reise & Freizeit",
    slug: "reise-freizeit",
    description: "Praktische Begleiter für Ausflüge und unterwegs.",
    displayOrder: 4,
    isActive: true,
  },
  {
    id: mockCategoryIds.office,
    name: "Büro & Schreibwaren",
    slug: "buero-schreibwaren",
    description: "Schreibwaren und Helfer für einen aufgeräumten Schreibtisch.",
    displayOrder: 5,
    isActive: true,
  },
  {
    id: mockCategoryIds.gifts,
    name: "Geschenke",
    slug: "geschenke",
    description: "Kleine Aufmerksamkeiten und Geschenkideen für besondere Anlässe.",
    displayOrder: 6,
    isActive: true,
  },
];
