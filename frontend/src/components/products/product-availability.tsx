import { CircleCheck, CircleMinus, Clock3, PackageX } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InventoryAvailability } from "@/types/product";

const availabilityLabels = {
  "in-stock": { label: "Auf Lager", icon: CircleCheck, color: "text-primary" },
  "low-stock": { label: "Nur noch wenige verfügbar", icon: Clock3, color: "text-foreground" },
  "out-of-stock": { label: "Ausverkauft", icon: PackageX, color: "text-muted-foreground" },
  unavailable: { label: "Nicht verfügbar", icon: CircleMinus, color: "text-muted-foreground" },
} satisfies Record<InventoryAvailability, { label: string; icon: typeof CircleCheck; color: string }>;

export function ProductAvailability({
  availability,
  className,
}: {
  availability: InventoryAvailability;
  className?: string;
}) {
  const { label, icon: Icon, color } = availabilityLabels[availability];

  return (
    <p className={cn("flex items-start gap-1.5 text-xs/4", color, className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
      <span className="min-w-0 wrap-anywhere">{label}</span>
    </p>
  );
}
