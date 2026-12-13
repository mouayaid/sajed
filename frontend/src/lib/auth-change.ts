export const authChangeEvent = "sajed-auth-changed";
export const authChangeStorageKey = "sajed.auth.change";

export type AuthChange = { kind: "login"; customerId: string | null } | { kind: "logout" };
export type LocalAuthChange = AuthChange & { draftIdentity: string | null };

export function announceAuthChange(change: AuthChange, draftIdentity: string | null) {
  window.dispatchEvent(new CustomEvent<LocalAuthChange>(authChangeEvent, { detail: { ...change, draftIdentity } }));
  try {
    const nonce = crypto.getRandomValues(new Uint32Array(1))[0];
    localStorage.setItem(authChangeStorageKey, JSON.stringify({ kind: change.kind, at: Date.now(), nonce }));
  } catch { /* Same-tab subscribers still receive the change. */ }
}
