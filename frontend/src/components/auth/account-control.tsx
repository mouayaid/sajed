"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { announceAuthChange, authChangeEvent, authChangeStorageKey } from "@/lib/auth-change";
import { useCart } from "@/components/cart/cart-provider";

type Session = { email: string; roles: string[] };

export function AccountControl() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const { captureDraftIdentity } = useCart();

  useEffect(() => {
    let version = 0;
    const refresh = async () => {
      const current = ++version;
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        const account = response.ok ? await response.json() as Session : null;
        if (version === current) setSession(account);
      } catch {
        if (version === current) setSession(null);
      }
    };
    const storage = (event: StorageEvent) => { if (event.key === authChangeStorageKey) void refresh(); };
    void refresh();
    window.addEventListener(authChangeEvent, refresh);
    window.addEventListener("storage", storage);
    return () => {
      ++version;
      window.removeEventListener(authChangeEvent, refresh);
      window.removeEventListener("storage", storage);
    };
  }, []);

  if (session === undefined) return <span className="h-11 w-11" aria-hidden="true" />;
  if (!session) return <Link href="/anmelden" aria-label="Anmelden" className={buttonVariants({ variant: "ghost", className: "h-11 w-11 px-0 text-muted-foreground lg:w-auto lg:px-3" })}><UserRound aria-hidden="true" className="size-5" /><span className="hidden lg:inline">Anmelden</span></Link>;

  async function logout() {
    setBusy(true);
    setLogoutFailed(false);
    try {
      const csrf = await fetch("/api/auth/csrf", { cache: "no-store" }).then(r => r.json() as Promise<{ token?: string }>);
      const draftIdentity = captureDraftIdentity();
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "X-CSRF-TOKEN": csrf.token ?? "" } });
      if (!response.ok && response.status !== 401) throw new Error("Logout failed");
      setSession(null);
      announceAuthChange({ kind: "logout" }, draftIdentity);
    } catch {
      setLogoutFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <div className="flex items-center gap-1">
    <Link href="/konto" aria-label="Mein Konto" className={cn(buttonVariants({ variant: "ghost" }), "h-11 gap-2 px-0 text-muted-foreground lg:px-3")}><UserRound aria-hidden="true" className="size-5" /><span className="hidden max-w-40 truncate lg:inline">{session.email}</span></Link>
    <Button type="button" variant="ghost" disabled={busy} onClick={() => void logout()} className="h-11 px-2 text-muted-foreground">{busy ? "…" : "Abmelden"}</Button>
    {logoutFailed && <span role="alert" className="text-xs text-destructive-text">Abmelden fehlgeschlagen.</span>}
  </div>;
}
