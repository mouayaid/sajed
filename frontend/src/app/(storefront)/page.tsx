import { ShoppingBag, ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { storeConfig } from "@/config/store";

export default function Home() {
  return (
    <Container as="main" className="flex flex-1 items-center justify-center py-5 sm:py-6">
      <div className="flex w-full max-w-2xl flex-col items-center gap-3 rounded-xl border border-border bg-card px-4 py-6 text-center text-card-foreground shadow-xs sm:gap-5 sm:px-12 sm:py-10">
        {/* Temporary brand icon */}
        <div className="grid size-16 place-items-center rounded-xl bg-primary text-primary-foreground">
          <ShoppingBag aria-hidden="true" size={32} strokeWidth={1.5} />
        </div>

        {/* Development status */}
        <Badge variant="outline" className="h-auto bg-accent px-3 py-1 text-accent-foreground">
          Bald verfügbar
        </Badge>

        {/* Brand name */}
        <h1 className="text-5xl font-bold tracking-[0.1em] text-primary sm:text-7xl">
          {storeConfig.name}
        </h1>

        {/* Slogan */}
        <h2 className="text-xl leading-snug font-semibold">
          {storeConfig.slogan}
        </h2>

        {/* Description */}
        <p className="max-w-sm text-base leading-relaxed text-muted-foreground">
          Praktische Produkte, moderne Accessoires und
          besondere Ideen für deinen Alltag.
        </p>

        {/* Temporary call to action */}
        <Button
          size="lg"
          disabled
          className="mt-1 h-11 gap-2 px-4 disabled:border-border disabled:bg-secondary disabled:text-secondary-foreground disabled:opacity-100"
        >
          Jetzt entdecken
          <ArrowRight aria-hidden="true" size={18} />
        </Button>

        {/* Development footer */}
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {storeConfig.name} — Online-Shop in Entwicklung
        </p>
      </div>
    </Container>
  );
}
