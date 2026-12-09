"use client";

import { useEffect, useState } from "react";

export default function AccountPage() {
  const [email, setEmail] = useState("");
  useEffect(() => { void fetch("/api/auth/me", { cache: "no-store" }).then(async response => { if (response.ok) setEmail((await response.json()).email); }); }, []);
  return <main className="mx-auto max-w-2xl px-4 py-12"><h1 className="mb-4 text-3xl font-semibold">Mein Konto</h1>{email ? <p>Angemeldet als {email}.</p> : <p>Bitte melde dich an, um dein Konto zu sehen.</p>}</main>;
}
