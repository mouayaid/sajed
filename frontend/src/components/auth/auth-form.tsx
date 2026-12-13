"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthFields } from "./auth-fields";
import { announceAuthChange } from "@/lib/auth-change";
import { useCart } from "@/components/cart/cart-provider";
import type { AccountProfile } from "@/components/cart/cart-store";
import { loginDestination } from "@/lib/checkout";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const { captureDraftIdentity, beginAuthOperation } = useCart();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    const form = new FormData(event.currentTarget);
    const credentials = Object.fromEntries(form);
    const payload = mode === "login" ? { ...credentials, rememberMe: form.has("rememberMe") } : credentials;
    let loginSent = false;
    try {
      const csrf = await fetch("/api/auth/csrf").then((response) => response.json() as Promise<{ token?: string }>);
      const isCurrentLogin = mode === "login" ? beginAuthOperation() : undefined;
      const draftIdentity = mode === "login" ? captureDraftIdentity() : null;
      loginSent = mode === "login";
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json", ...(csrf.token ? { "X-CSRF-TOKEN": csrf.token } : {}) }, body: JSON.stringify(payload) });
      if (!response.ok) {
        loginSent &&= response.status >= 500;
        throw new Error("Authentication request failed");
      }
      if (mode === "login") {
        const account = await response.json() as AccountProfile;
        const current = isCurrentLogin?.();
        announceAuthChange({ kind: "login", customerId: account.roles.includes("Customer") ? account.customerId : null }, draftIdentity);
        if (!current) return;
      }
      router.push(mode === "login" ? loginDestination(new URLSearchParams(window.location.search).get("weiter")) : "/");
    } catch {
      if (loginSent) announceAuthChange({ kind: "login", customerId: null }, null);
      setError("Die Eingaben konnten nicht verarbeitet werden.");
    } finally {
      setBusy(false);
    }
  }
  return <form method="post" onSubmit={submit} className="grid gap-4" noValidate>
    <AuthFields>
      <label className="grid gap-1"><span>E-Mail-Adresse</span><input name="email" type="email" required autoComplete="email" className="rounded border p-2" /></label>
      <label className="grid gap-1"><span>Passwort</span><span className="flex gap-2"><input name="password" type={showPassword ? "text" : "password"} required minLength={12} autoComplete={mode === "login" ? "current-password" : "new-password"} className="min-w-0 flex-1 rounded border p-2" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="rounded border px-3">{showPassword ? "Verbergen" : "Anzeigen"}</button></span></label>
      {mode === "login" && <label className="flex gap-2"><input name="rememberMe" type="checkbox" value="true" /> Angemeldet bleiben</label>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <button disabled={busy} className="rounded bg-primary px-4 py-2 text-primary-foreground">{busy ? "Bitte warten …" : mode === "login" ? "Anmelden" : "Konto erstellen"}</button>
    </AuthFields>
  </form>;
}
