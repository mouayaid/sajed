import { cn } from "@/lib/utils";
import type { Category } from "@/types/category";
import { CategoryCard } from "./category-card";

type CategoryGridProps = {
  categories: readonly Category[];
  showDescriptions?: boolean;
  className?: string;
};

export function CategoryGrid({ categories, showDescriptions = true, className }: CategoryGridProps) {
  if (categories.length === 0) {
    return (
      <p className={cn("rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground", className)}>
        Keine Kategorien gefunden.
      </p>
    );
  }

  return (
    <ul role="list" className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6", className)}>
      {categories.map((category) => (
        <li key={category.id} className="min-w-0">
          <CategoryCard category={category} showDescription={showDescriptions} />
        </li>
      ))}
    </ul>
  );
}
