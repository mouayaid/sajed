import type { Product } from "@/types/product";
import { ProductImageFrame } from "./product-image";

const mainSizes = "(min-width: 1440px) 680px, (min-width: 1024px) 46vw, (min-width: 768px) 672px, 92vw";
const mainClass = "rounded-xl ring-1 ring-inset ring-border";

export function ProductGallery({ product, preferredImageId }: { product: Product; preferredImageId?: string }) {
  const images = product.images
    .filter(({ src }) => src.trim())
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.displayOrder - b.displayOrder);
  const selectedIndex = Math.max(0, images.findIndex(({ id }) => id === preferredImageId));

  return (
    <section aria-label="Produktbilder" className="w-full max-w-2xl min-w-0 mx-auto lg:max-w-none">
      {images.length < 2 ? (
        <ProductImageFrame image={images[0] ?? null} sizes={mainSizes} loading="eager" className={mainClass} />
      ) : (
        <fieldset key={product.id} className="relative min-w-0">
          <legend className="sr-only">Produktbild wählen</legend>
          <div aria-hidden="true" className="aspect-square" />
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((image, index) => {
              const id = `gallery-${product.id}-${index}`;
              return (
                <div key={image.id} className="contents">
                  <input id={id} type="radio" name={`gallery-${product.id}`} defaultChecked={index === selectedIndex} className="peer sr-only" />
                  <label htmlFor={id}
                    className="block size-14 cursor-pointer overflow-hidden rounded-lg border-2 border-border hover:border-primary peer-checked:border-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring forced-colors:peer-checked:border-4 forced-colors:peer-checked:border-double sm:size-16"
                  >
                    <span className="sr-only">{image.alt}</span>
                    <ProductImageFrame image={image} sizes="64px" decorative />
                  </label>
                  <div className="absolute inset-x-0 top-0 hidden peer-checked:block">
                    <ProductImageFrame image={image} sizes={mainSizes} loading={index === selectedIndex ? "eager" : "lazy"} className={mainClass} />
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>
      )}
    </section>
  );
}
