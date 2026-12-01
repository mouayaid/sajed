import { Leaf, Sparkle } from "lucide-react";

export function LifestyleBanner() {
  return (
    <section
      aria-labelledby="lifestyle-heading"
      className="relative isolate overflow-hidden rounded-2xl bg-primary px-5 py-7 text-primary-foreground sm:px-8 sm:py-8 lg:rounded-3xl lg:px-10"
    >
      <div className="relative z-10 sm:max-w-[62%] lg:max-w-2xl">
        <p className="text-xs font-medium tracking-[0.16em] uppercase">Dein Alltag. Dein Stil.</p>
        <h2 id="lifestyle-heading" className="mt-2 max-w-[25ch] text-2xl leading-tight font-semibold tracking-tight sm:text-3xl lg:text-4xl">
          Kleine Dinge. Großer Unterschied.
        </h2>
        <p className="mt-2 text-sm text-primary-foreground/85 sm:text-base">
          Praktische Ideen für die schönen Momente im Alltag.
        </p>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 overflow-hidden sm:block">
        <div className="absolute -top-24 -right-12 size-96 rotate-[-24deg] rounded-[45%] border border-primary-foreground/20" />
        <div className="absolute -top-16 -right-4 size-80 rotate-[-24deg] rounded-[45%] border border-primary-foreground/20" />
        <div className="absolute -top-8 right-4 size-64 rotate-[-24deg] rounded-[45%] border border-primary-foreground/20 bg-primary-foreground/5" />
        <Leaf className="absolute top-1/2 right-18 size-20 -translate-y-1/2 -rotate-12 text-primary-foreground/60 lg:right-26" strokeWidth={0.85} />
        <Sparkle className="absolute top-7 right-14 size-5 text-primary-foreground/70 lg:right-20" strokeWidth={1.2} />
      </div>
    </section>
  );
}
