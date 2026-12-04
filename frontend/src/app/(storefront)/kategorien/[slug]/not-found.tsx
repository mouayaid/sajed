import Link from "next/link";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { storefrontRoutes } from "@/config/navigation";

export default function CategoryNotFound() {
  return (
    <Container className="pt-3 pb-10 sm:pt-5 sm:pb-12 lg:pb-16">
      <CatalogueBreadcrumbs current="Kategorie nicht gefunden" parents={[storefrontRoutes.categories]} />
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-primary sm:text-4xl">Kategorie nicht gefunden</h1>
      <p className="mt-2 text-muted-foreground">Diese Kategorie ist nicht verfügbar.</p>
      <Link href={storefrontRoutes.categories.href} className="mt-2 inline-flex min-h-11 items-center rounded-sm font-medium text-primary underline underline-offset-4">
        Zu den Kategorien
      </Link>
    </Container>
  );
}
