import { Fragment } from "react";
import Link from "next/link";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { storefrontRoutes } from "@/config/navigation";

export function CatalogueBreadcrumbs({ current, parents = [] }: {
  current: string;
  parents?: readonly { href: string; label: string }[];
}) {
  return (
    <Breadcrumb aria-label="Brotkrumennavigation">
      <BreadcrumbList role="list">
        {[storefrontRoutes.home, ...parents].map(({ href, label }) => (
          <Fragment key={href}>
            <BreadcrumbItem>
              <Link href={href} className="inline-flex min-h-11 items-center rounded-sm text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary">
                {label}
              </Link>
            </BreadcrumbItem>
            <BreadcrumbSeparator>/</BreadcrumbSeparator>
          </Fragment>
        ))}
        <BreadcrumbItem><BreadcrumbPage role={undefined} aria-disabled={undefined}>{current}</BreadcrumbPage></BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
