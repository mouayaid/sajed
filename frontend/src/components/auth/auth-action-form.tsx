"use client";

import { useState, type FormEvent } from "react";
import { AuthFields } from "./auth-fields";

type Mode = "confirm-email" | "forgot-password" | "reset-password";

export function AuthActionForm({ mode }: { mode: Mode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(null); setError(null);
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    const csrf = await fetch("/api/auth/csrf", { cache: "no-store" }).then(r => r.json() as Promise<{ token?: string }>);
    const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json", "X-CSRF-TOKEN": csrf.token ?? "" }, body: JSON.stringify(payload) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) setError(body.message ?? "Die Anfrage konnte nicht verarbeitet werden."); else setMessage(body.message ?? "Die Anfrage wurde verarbeitet.");
  }
  return <form method="post" onSubmit={submit} className="grid gap-4" noValidate>
    <AuthFields>
      <label className="grid gap-1"><span>E-Mail-Adresse</span><input name="email" type="email" required autoComplete="email" className="rounded border p-2" /></label>
      {mode !== "forgot-password" && <label className="grid gap-1"><span>{mode === "confirm-email" ? "Bestätigungs-Token" : "Reset-Token"}</span><input name="token" required className="rounded border p-2" /></label>}
      {mode === "reset-password" && <label className="grid gap-1"><span>Neues Passwort</span><input name="password" type="password" required minLength={12} autoComplete="new-password" className="rounded border p-2" /></label>}
      {error && <p role="alert" className="text-destructive">{error}</p>}{message && <p role="status">{message}</p>}
      <button className="rounded bg-primary px-4 py-2 text-primary-foreground">Absenden</button>
    </AuthFields>
  </form>;
}
