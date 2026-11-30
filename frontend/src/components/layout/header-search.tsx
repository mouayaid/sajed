"use client";

import { useId } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function HeaderSearch() {
  const id = useId();
  const statusId = `${id}-status`;

  return (
    <form role="search" aria-label="Produktsuche" onSubmit={(event) => event.preventDefault()}>
      <div className="relative">
        <label className="sr-only" htmlFor={id}>
          Produkte suchen
        </label>
        <Input
          id={id}
          type="search"
          placeholder="Was suchst du?"
          aria-describedby={statusId}
          className="h-11 bg-background/50 pr-14 pl-3 focus-visible:ring-2 focus-visible:ring-ring md:text-base"
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          disabled
          aria-label="Suchen"
          className="absolute inset-y-0 right-0 size-11 text-muted-foreground disabled:opacity-100"
        >
          <Search aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <p id={statusId} className="mt-1.5 text-xs leading-snug text-muted-foreground">
        Die Suche ist noch nicht verfügbar.
      </p>
    </form>
  );
}
