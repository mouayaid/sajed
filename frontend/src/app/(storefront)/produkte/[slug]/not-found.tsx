import Link from "next/link";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { buttonVariants } from "@/components/ui/button";
import { storefrontRoutes } from "@/config/navigation";
import { productNotFound } from "@/lib/product-not-found";

export default function ProductNotFound() {
  const products = { href: storefrontRoutes.products.href, label: "Produkte" };

  return (
    <Container className="pt-3 pb-12 sm:pt-5">
      <CatalogueBreadcrumbs current={productNotFound.title} parents={[products]} />
      <div className="mt-4 space-y-3 rounded-xl border border-border bg-card p-5 sm:p-7">
        <h1 className="text-2xl font-semibold text-primary sm:text-3xl">{productNotFound.title}</h1>
        <p className="text-muted-foreground">{productNotFound.description}</p>
        <Link href={products.href} prefetch={false} className={buttonVariants({ className: "min-h-11" })}>{productNotFound.action}</Link>
      </div>
    </Container>
  );
}
