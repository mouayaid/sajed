import type { Category } from "@/types/category";
import { CategoryGrid } from "./category-grid";
import { SectionHeading } from "./section-heading";

export function CategoriesSection({ categories }: { categories: readonly Category[] }) {
  return (
    <section
      id="kategorien"
      aria-labelledby="kategorien-heading"
      tabIndex={-1}
      className="scroll-mt-4 space-y-4 border-t border-primary/15 pt-5 focus-visible:outline-offset-4 sm:space-y-5 sm:pt-6"
    >
      <SectionHeading
        id="kategorien-heading"
        title="Entdecke unsere Kategorien"
        description="Finde das Passende für deinen Alltag."
      />
      <CategoryGrid categories={categories} />
    </section>
  );
}
