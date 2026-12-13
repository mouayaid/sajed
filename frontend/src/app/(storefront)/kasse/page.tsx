import type { Metadata } from "next";
import { CheckoutContents } from "@/components/checkout/checkout-contents";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = { title: "Kasse", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <Container className="space-y-5 pt-6 pb-12 sm:pt-8 lg:pb-20">
      <CheckoutContents />
    </Container>
  );
}
