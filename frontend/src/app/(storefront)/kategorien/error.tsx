"use client";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export default function CategoryError({ retry }: { retry: () => void }) {
  return (
    <Container className="py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-primary sm:text-4xl">Kategorien</h1>
      <div role="alert" className="mt-5 rounded-xl border border-border bg-card p-5">
        <p>Die Kategorieinformationen konnten nicht geladen werden.</p>
        <Button type="button" onClick={retry} className="mt-4 h-11 focus-visible:ring-ring motion-reduce:transition-none">
          Erneut versuchen
        </Button>
      </div>
    </Container>
  );
}
