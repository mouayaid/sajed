import { ShoppingBag, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-6">
      <div className="flex max-w-xl flex-col items-center gap-6 text-center">

        {/* Temporary brand icon */}
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-neutral-900 text-white">
          <ShoppingBag size={36} strokeWidth={1.5} />
        </div>

        {/* Development status */}
        <Badge variant="outline" className="text-neutral-600">
          Bald verfügbar
        </Badge>

        {/* Brand name */}
        <h1 className="text-6xl font-bold tracking-[0.15em] text-neutral-900 sm:text-8xl">
          SAJED
        </h1>

        {/* Slogan */}
        <h2 className="text-xl font-medium text-neutral-800">
          Entdecke deinen Alltag neu.
        </h2>

        {/* Description */}
        <p className="max-w-md text-base leading-relaxed text-neutral-500">
          Praktische Produkte, moderne Accessoires und
          besondere Ideen für deinen Alltag.
        </p>

        {/* Temporary call to action */}
        <Button
          size="lg"
          disabled
          className="mt-2 bg-neutral-900 text-white"
        >
          Jetzt entdecken
          <ArrowRight size={18} />
        </Button>

        {/* Development footer */}
        <p className="mt-8 text-xs text-neutral-400">
          SAJED — Online-Shop in Entwicklung
        </p>

      </div>
    </main>
  );
}