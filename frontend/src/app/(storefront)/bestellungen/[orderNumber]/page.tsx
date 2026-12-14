import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { OrderDetails } from "@/components/orders/order-details";

export const metadata: Metadata = { title: "Bestellvorbereitung", robots: { index: false } };
export const instant = false;

async function Details({ params }: Pick<PageProps<"/bestellungen/[orderNumber]">, "params">) {
  const { orderNumber } = await params;
  return <OrderDetails orderNumber={orderNumber} />;
}

export default function OrderPage({ params }: PageProps<"/bestellungen/[orderNumber]">) {
  return (
    <Container className="space-y-5 pt-6 pb-12 sm:pt-8 lg:pb-20">
      <h1 className="text-3xl font-semibold text-primary sm:text-4xl">Bestellvorbereitung</h1>
      <Suspense fallback={<p role="status">Bestellung wird geladen …</p>}>
        <Details params={params} />
      </Suspense>
    </Container>
  );
}
