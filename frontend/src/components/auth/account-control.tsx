"use client";

import Link from "next/link";
import { useState } from "react";
import { RotateCw, UserRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { announceAuthChange } from "@/lib/auth-change";
import { useCart } from "@/components/cart/cart-provider";

export function AccountControl() {
  const { captureDraftIdentity, session, retry, expireSession, beginAuthOperation } = useCart();
  const [logoutState, setLogoutState] = useState<{ generation: number; failed: boolean }>();
  if (session.kind === "guest") return <Link href="/anmelden" aria-label="Anmelden" className={buttonVariants({ variant: "ghost", className: "h-11 w-11 px-0 text-muted-foreground lg:w-auto lg:px-3" })}><UserRound aria-hidden="true" className="size-5" /><span className="hidden lg:inline">Anmelden</span></Link>;
  if (session.kind === "unknown") return session.failed
    ? <Button type="button" variant="ghost" aria-label="Anmeldung erneut prüfen" className="size-11" onClick={() => void retry()}><RotateCw aria-hidden="true" /></Button>
    : <span className="h-11 w-11" aria-hidden="true" />;
  const { account, generation } = session;
  const currentLogout = logoutState?.generation === generation ? logoutState : undefined;
  const busy = currentLogout !== undefined && !currentLogout.failed;

  async function logout() {
    const isCurrent = beginAuthOperation();
    const attempt = { generation, failed: false };
    setLogoutState(attempt);
    let failed = false;
    let sent = false;
    try {
      const csrf = await fetch("/api/auth/csrf", { cache: "no-store" }).then(r => r.json() as Promise<{ token?: string }>);
      if (!isCurrent()) return;
      if (!csrf.token) throw new Error("Missing logout token");
      const draftIdentity = captureDraftIdentity();
      sent = true;
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "X-CSRF-TOKEN": csrf.token } });
      if (!response.ok && response.status !== 401) {
        sent = response.status >= 500;
        throw new Error("Logout failed");
      }
      // A rejected or superseded request only tells us to check the browser's current cookie.
      const confirmedLogout = response.ok && isCurrent();
      if (confirmedLogout) expireSession(generation);
      announceAuthChange({ kind: "logout" }, confirmedLogout ? draftIdentity : null);
    } catch {
      if (sent) announceAuthChange({ kind: "logout" }, null);
      failed = true;
    } finally {
      setLogoutState(current => current === attempt ? (failed ? { generation, failed } : undefined) : current);
    }
  }
  return <div className="flex items-center gap-1">
    <Link href="/konto" aria-label="Mein Konto" className={cn(buttonVariants({ variant: "ghost" }), "h-11 gap-2 px-0 text-muted-foreground lg:px-3")}><UserRound aria-hidden="true" className="size-5" /><span className="hidden max-w-40 truncate lg:inline">{account.email}</span></Link>
    <Button type="button" variant="ghost" disabled={busy} onClick={() => void logout()} className="h-11 px-2 text-muted-foreground">{busy ? "…" : "Abmelden"}</Button>
    {currentLogout?.failed && <span role="alert" className="text-xs text-destructive-text">Abmelden fehlgeschlagen.</span>}
  </div>;
}
