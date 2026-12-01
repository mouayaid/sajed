import { Backpack, Gift, Headphones, House, LayoutGrid, NotebookPen, Shirt, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { Card } from "@/components/ui/card";
import type { Category } from "@/types/category";

const categoryIcons: Readonly<Record<string, LucideIcon>> = {
  "haushalt-wohnen": House,
  "mode-accessoires": Shirt,
  "elektronik-zubehoer": Headphones,
  "reise-freizeit": Backpack,
  "buero-schreibwaren": NotebookPen,
  geschenke: Gift,
};

type CategoryCardProps = {
  category: Category;
  showDescription?: boolean;
  headingAs?: "h2" | "h3" | "h4";
};

export function CategoryCard({ category, showDescription = true, headingAs: Heading = "h3" }: CategoryCardProps) {
  const Icon = Object.hasOwn(categoryIcons, category.slug) ? categoryIcons[category.slug] : LayoutGrid;

  return (
    <article className="h-full min-w-0" lang="de">
      <Card className="h-full items-start gap-2.5 p-3 ring-border sm:gap-3 sm:p-4">
        <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-background text-primary sm:size-14">
          {category.image?.src.trim() ? (
            <Image src={category.image.src} alt={category.image.alt} fill sizes="(min-width: 640px) 56px, 48px" className="object-cover" />
          ) : (
            <Icon aria-hidden="true" className="size-5 sm:size-6" strokeWidth={1.5} />
          )}
        </span>
        <Heading className="w-full text-sm leading-snug font-semibold wrap-anywhere hyphens-auto text-primary sm:text-base">
          {category.name}
        </Heading>
        {showDescription && category.description && (
          <p className="w-full text-xs leading-normal wrap-anywhere hyphens-auto text-primary sm:text-sm">
            {category.description}
          </p>
        )}
      </Card>
    </article>
  );
}
