"use client";

import { useCart } from "@/components/cart/cart-provider";
import { sessionError } from "@/components/cart/cart-store";
import { Button } from "@/components/ui/button";

export default function AccountPage() {
  const { session, retry } = useCart();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="mb-4 text-3xl font-semibold">Mein Konto</h1>
      {session.kind === "authenticated" && <p>Angemeldet als {session.account.email}.</p>}
      {session.kind === "guest" && <p>Bitte melde dich an, um dein Konto zu sehen.</p>}
      {session.kind === "unknown" && (session.failed
        ? <><p role="alert">{sessionError}</p><Button type="button" variant="outline" className="mt-3" onClick={() => void retry()}>Erneut versuchen</Button></>
        : <p role="status">Anmeldung wird geprüft …</p>)}
    </div>
  );
}
