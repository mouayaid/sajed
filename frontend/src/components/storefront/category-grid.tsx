import { cn } from "@/lib/utils";
import type { Category, CategoryId } from "@/types/category";
import { CategoryCard } from "./category-card";

type CategoryGridProps = {
  categories: readonly Category[];
  showDescriptions?: boolean;
  className?: string;
  headingAs?: "h2" | "h3";
  productCounts?: ReadonlyMap<CategoryId, number>;
};

export function CategoryGrid({ categories, showDescriptions = true, className, headingAs, productCounts }: CategoryGridProps) {
  if (categories.length === 0) {
    return (
      <p className={cn("rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground", className)}>
        Derzeit sind keine Kategorien verfügbar.
      </p>
    );
  }

  return (
    <ul role="list" className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6", className)}>
      {categories.map((category) => (
        <li key={category.id} className="min-w-0">
          <CategoryCard category={category} showDescription={showDescriptions} headingAs={headingAs} productCount={productCounts?.get(category.id)} />
        </li>
      ))}
    </ul>
  );
}
