import "./hero-visual.css";

export function HeroVisual() {
  return (
    <div
      aria-hidden="true"
      className="storefront-hero-visual relative isolate aspect-[6/5] overflow-hidden rounded-2xl bg-secondary ring-1 ring-primary/10 sm:aspect-[8/5] lg:aspect-auto lg:h-[clamp(27.5rem,35vw,30rem)] lg:rounded-3xl"
    >
      <div className="arch" />
      <div className="surface" />
      <div className="fabric" />
      <div className="notebook" />
      <div className="saucer" />
      <div className="handle" />
      <div className="cup" />
      <div className="light" />
    </div>
  );
}
