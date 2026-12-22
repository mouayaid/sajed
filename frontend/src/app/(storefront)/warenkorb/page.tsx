import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CartContents } from "@/components/cart/cart-contents";
import { Container } from "@/components/layout/container";
import { CatalogueBreadcrumbs } from "@/components/storefront/catalogue-breadcrumbs";
import { getCartCatalogue } from "@/services/cart-catalogue";

export const metadata: Metadata = { title: "Warenkorb", robots: { index: false } };
export const instant = false;

async function CurrentCart() {
  await connection();
  return <CartContents catalogue={await getCartCatalogue()} />;
}

export default function CartPage() {
  return (
    <Container className="pt-3 pb-12 sm:pt-5 lg:pb-20">
      <CatalogueBreadcrumbs current="Warenkorb" />
      <Suspense fallback={<p role="status">Warenkorb wird geladen …</p>}>
        <CurrentCart />
      </Suspense>
    </Container>
  );
}
