"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavigationCurrent, type NavigationEntry } from "@/config/navigation";

type CurrentPageLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  href: NavigationEntry["href"];
};

export function CurrentPageLink({ href, ...props }: CurrentPageLinkProps) {
  const pathname = usePathname();

  return <Link {...props} href={href} aria-current={getNavigationCurrent(pathname, href)} />;
}
