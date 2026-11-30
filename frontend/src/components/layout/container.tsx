import type { ReactNode } from "react";
import { storeConfig } from "@/config/store";
import { cn } from "@/lib/utils";

type ContainerProps = {
  as?: "div" | "main";
  className?: string;
  children: ReactNode;
};

export function Container({ as: Component = "div", className, children }: ContainerProps) {
  return (
    <Component
      className={cn("content-shell", className)}
      style={{ maxWidth: storeConfig.maxContentWidth }}
    >
      {children}
    </Component>
  );
}
