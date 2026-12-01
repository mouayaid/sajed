import { ArrowRight, House, Sparkles } from "lucide-react";
import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button";
import { storeConfig } from "@/config/store";
import { cn } from "@/lib/utils";
import { HeroVisual } from "./hero-visual";

const actionClassName = "h-11 gap-2 px-4 disabled:opacity-100";

export function HeroSection() {
  return (
    <section aria-labelledby="storefront-hero-heading">
      <Container className="grid items-center gap-7 pt-8 pb-6 sm:gap-9 sm:pt-10 sm:pb-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-[clamp(2rem,4vw,4rem)] lg:pt-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
            <span aria-hidden="true" className="h-px w-6 bg-primary/55" />
            <span>Entdecke {storeConfig.name}</span>
          </p>

          <h1
            id="storefront-hero-heading"
            className="mt-4 max-w-[12ch] text-[clamp(2rem,8.8vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.055em] text-primary sm:mt-5 lg:text-[clamp(3rem,4.45vw,4rem)]"
          >
            {storeConfig.slogan}
          </h1>

          <p className="mt-4 max-w-[36ch] text-base leading-relaxed text-muted-foreground sm:mt-5 sm:text-lg">
            Praktische Produkte, moderne Accessoires und besondere Ideen für jeden Tag.
          </p>

          <div className="mt-6 flex flex-wrap gap-2.5 max-[359px]:flex-col sm:mt-7 sm:gap-3">
            <button
              type="button"
              disabled
              className={cn(
                buttonVariants({ size: "lg" }),
                actionClassName,
                "disabled:bg-primary/85",
              )}
            >
              Jetzt entdecken
              <ArrowRight aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                actionClassName,
                "disabled:border-primary/35 disabled:text-primary",
              )}
            >
              Unsere Kategorien
            </button>
          </div>

          <ul role="list" className="mt-6 flex flex-wrap gap-x-4 gap-y-2 border-t border-primary/15 pt-4 text-sm text-primary sm:mt-8 sm:w-fit sm:gap-x-6 sm:pt-5">
            <li className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
              Stilvoll ausgewählt
            </li>
            <li className="flex items-center gap-2">
              <House aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
              Für deinen Alltag
            </li>
          </ul>
        </div>

        <HeroVisual />
      </Container>
    </section>
  );
}
