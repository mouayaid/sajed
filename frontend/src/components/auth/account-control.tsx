"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Session = { email: string; roles: string[] };

export function AccountControl() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = () => fetch("/api/auth/me", { cache: "no-store" }).then(async response => {
      setSession(response.ok ? await response.json() : null);
    });
    void refresh();
    window.addEventListener("sajed-auth-changed", refresh);
    return () => window.removeEventListener("sajed-auth-changed", refresh);
  }, []);

  if (session === undefined) return <span className="h-11 w-11" aria-hidden="true" />;
  if (!session) return <Link href="/anmelden" aria-label="Anmelden" className={buttonVariants({ variant: "ghost", className: "h-11 w-11 px-0 text-muted-foreground lg:w-auto lg:px-3" })}><UserRound aria-hidden="true" className="size-5" /><span className="hidden lg:inline">Anmelden</span></Link>;

  async function logout() {
    setBusy(true);
    const csrf = await fetch("/api/auth/csrf", { cache: "no-store" }).then(r => r.json() as Promise<{ token?: string }>);
    await fetch("/api/auth/logout", { method: "POST", headers: { "X-CSRF-TOKEN": csrf.token ?? "" } });
    setSession(null); window.dispatchEvent(new Event("sajed-auth-changed")); setBusy(false);
  }
  return <div className="flex items-center gap-1">
    <Link href="/konto" aria-label="Mein Konto" className={cn(buttonVariants({ variant: "ghost" }), "h-11 gap-2 px-0 text-muted-foreground lg:px-3")}><UserRound aria-hidden="true" className="size-5" /><span className="hidden max-w-40 truncate lg:inline">{session.email}</span></Link>
    <Button type="button" variant="ghost" disabled={busy} onClick={() => void logout()} className="h-11 px-2 text-muted-foreground">{busy ? "…" : "Abmelden"}</Button>
  </div>;
}
