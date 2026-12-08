import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { getVariantImage } from "@/lib/product-utils";
import { cn } from "@/lib/utils";
import type { Product, ProductImage as CatalogueImage, ProductVariant } from "@/types/product";

type ProductImageProps = {
  product: Product;
  variant?: ProductVariant | null;
  sizes?: string;
  className?: string;
};

export function ProductImage({ product, variant, sizes = "100vw", className }: ProductImageProps) {
  return <ProductImageFrame image={getVariantImage(product, variant)} sizes={sizes} className={className} />;
}

export function ProductImageFrame({ image, sizes, className, loading, decorative }: {
  image: CatalogueImage | null;
  sizes: string;
  className?: string;
  loading?: "eager" | "lazy";
  decorative?: boolean;
}) {
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-background", className)}>
      {image?.src.trim() ? (
        <Image src={image.src} alt={decorative ? "" : image.alt} fill sizes={sizes} loading={loading} className="object-cover" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-linear-to-br from-card via-background to-secondary p-2 text-center text-primary">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card/75 ring-1 ring-primary/10 sm:size-12">
            <ImageIcon aria-hidden="true" className="size-4 sm:size-5" strokeWidth={1.5} />
          </span>
          {!decorative && <span className="max-w-32 text-xs leading-snug wrap-anywhere">Kein Produktbild verfügbar</span>}
        </div>
      )}
    </div>
  );
}
