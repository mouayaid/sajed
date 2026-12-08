import type { Metadata } from "next";
import { CartContents } from "@/components/cart/cart-contents";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { getCartCatalogue } from "@/services/cart-catalogue";

export const metadata: Metadata = { title: "Warenkorb", robots: { index: false } };

export default async function CartPage() {
  const catalogue = await getCartCatalogue();
  return (
    <Container className="pt-3 pb-12 sm:pt-5 lg:pb-20">
      <CatalogueBreadcrumbs current="Warenkorb" />
      <CartContents catalogue={catalogue} />
    </Container>
  );
}
