import { authChangeEvent, authChangeStorageKey, type LocalAuthChange } from "@/lib/auth-change";
import {
  addCartItem, cartQuantityLimit, cartStorageKey, cartTotals, changeCartQuantity, readCart, readCartIdentities, removeCartItem, writeCart,
  type CartItem, type CartMerchandise,
} from "@/lib/cart";

type Availability = "available" | "unavailable" | "out-of-stock" | "quantity-reduced" | "price-limit";
export type CartLine = Omit<CartMerchandise, "slug" | "priceCents"> & CartItem & {
  slug: string | null;
  priceCents: number | null;
  subtotalCents: number | null;
  availability: Availability;
};

type Adjustment = { variantId: string; requestedQuantity: number; addedQuantity: number; reason: "limited" | "unavailable" };
export type RemoteCart = {
  customerId: string;
  items: readonly CartLine[];
  quantity: number;
  subtotalCents: number;
  adjustments: readonly Adjustment[];
  csrfToken: string | null;
};
type PendingMerge = { customerId: string; mergeId: string; items: readonly CartItem[] };
type CartState = {
  mode: "loading" | "guest" | "customer" | "error";
  items: readonly CartItem[];
  remote: RemoteCart | null;
  ready: boolean;
  persistent: boolean;
  error?: string;
  notice?: string;
};
export type AccountProfile = { customerId: string; email: string; roles: string[] };
type Session = { generation: number } & (
  | { kind: "unknown"; failed: boolean }
  | { kind: "guest" }
  | { kind: "authenticated"; account: AccountProfile }
);
type CartSnapshot = CartState & { session: Session; checkingSession: boolean };

export const serverCart: CartSnapshot = {
  mode: "loading", items: [], remote: null, ready: false, persistent: true,
  session: { kind: "unknown", failed: false, generation: 0 },
  checkingSession: false,
};
export const sessionError = "Die Anmeldung konnte momentan nicht geprüft werden.";
const cartError = "Der Kundenwarenkorb ist momentan nicht erreichbar. Bitte versuchen Sie es erneut.";
const restrictedCart = "Dieses Konto hat keinen Kundenwarenkorb.";
const mergeError = "Der Gastwarenkorb wurde für einen neuen Versuch gespeichert. Die Zusammenführung konnte nicht bestätigt werden.";
const archiveKey = (customerId: string) => `${cartStorageKey}.pending.${customerId}`;

function decodeMerge(raw: string | null): PendingMerge | null {
  try {
    const value = JSON.parse(raw ?? "null");
    if (typeof value?.mergeId === "string" && typeof value?.customerId === "string" && value.customerId) {
      return { customerId: value.customerId, mergeId: value.mergeId, items: readCartIdentities(raw) };
    }
  } catch { /* Invalid storage is handled by the guest cart parser. */ }
  return null;
}

function guestDraftId(raw: string | null): string | undefined {
  try {
    const id = JSON.parse(raw ?? "null")?.mergeId;
    if (typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return id;
  } catch { /* Invalid storage is handled by the guest cart parser. */ }
}

function draftIdentity(raw: string | null) {
  // Legacy drafts have no merge ID. A normalized snapshot identifies their contents until they are edited or bound.
  return raw === null ? null : guestDraftId(raw) ?? writeCart(readCartIdentities(raw));
}

function newDraftId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function adjustmentNotice(adjustments: readonly Adjustment[]) {
  if (!adjustments.length) return "Der Gastwarenkorb wurde übernommen.";
  const missing = adjustments.filter(({ reason }) => reason === "unavailable").length;
  const limited = adjustments.length - missing;
  const messages = ["Der Gastwarenkorb wurde zusammengeführt."];
  if (limited) messages.push(limited === 1 ? "Eine Menge wurde an die verfügbare Menge angepasst." : `${limited} Mengen wurden an die verfügbare Menge angepasst.`);
  if (missing) messages.push(missing === 1 ? "Ein nicht verfügbarer Artikel wurde nicht übernommen." : `${missing} nicht verfügbare Artikel wurden nicht übernommen.`);
  return messages.join(" ");
}

async function cartRequest(path = "", method = "GET", token?: string, body?: object): Promise<Response> {
  const headers = new Headers();
  if (token) headers.set("x-csrf-token", token);
  if (body) headers.set("content-type", "application/json");
  return fetch(`/api/cart${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(12_000),
  });
}

export function createCartStore() {
  const guestCatalogue = new Map<string, CartMerchandise>();
  const listeners = new Set<() => void>();
  const memory = new Map<string, string | null>();
  let snapshot = serverCart;
  let guestStorageAvailable = true;
  let completeCatalogue = false;
  let revision = 0;
  let authOperationVersion = 0;
  let session = serverCart.session;
  let profileRequest: { controller: AbortController; done: Promise<void> } | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  function publish(next: CartState) {
    snapshot = { ...next, session, checkingSession: profileRequest !== undefined };
    listeners.forEach(listener => listener());
  }

  function confirmSession(account: AccountProfile | null) {
    const previous = session.kind === "authenticated" ? session.account : null;
    const sameAccount = Boolean(account && previous && account.customerId === previous.customerId &&
      account.roles.length === previous.roles.length && account.roles.every(role => previous.roles.includes(role)));
    if ((sameAccount && account?.email === previous?.email) || (!account && session.kind === "guest")) return;
    if (!sameAccount && session.kind !== "unknown") authOperationVersion++;
    const generation = session.generation + (sameAccount ? 0 : 1);
    session = account ? { kind: "authenticated", account, generation } : { kind: "guest", generation };
    publish(sameAccount ? snapshot : serverCart);
  }

  function resolveSession(restart: boolean) {
    if (!restart && profileRequest) return profileRequest.done;
    profileRequest?.controller.abort();
    const controller = new AbortController();
    const done = (async () => {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        });
        if (response.status === 401) {
          if (!controller.signal.aborted) confirmSession(null);
          return;
        }
        if (!response.ok) throw new Error("Session check failed");
        const account = await response.json() as AccountProfile;
        if (!account?.customerId || typeof account.email !== "string" || !Array.isArray(account.roles)) {
          throw new Error("Invalid account profile");
        }
        if (!controller.signal.aborted) confirmSession(account);
      } catch {
        if (!controller.signal.aborted && session.kind === "unknown") {
          session = { ...session, failed: true };
          publish(snapshot);
        }
      } finally {
        if (profileRequest?.controller === controller) {
          profileRequest = undefined;
          publish(snapshot);
        }
      }
    })();
    profileRequest = { controller, done };
    return done;
  }

  function expireSession(generation: number) {
    if (session.generation !== generation || session.kind !== "authenticated") return;
    profileRequest?.controller.abort();
    profileRequest = undefined;
    const version = ++revision;
    confirmSession(null);
    void withLock(async () => {
      if (version !== revision) return;
      archiveActiveDraft();
      restoreGuest();
    });
  }

  function cartFailure(status: number, generation: number) {
    if (status === 401) {
      expireSession(generation);
      return;
    }
    publish({ ...serverCart, mode: "error", error: status === 403 ? restrictedCart : cartError });
  }

  function read(key: string) {
    if (guestStorageAvailable) {
      try { memory.set(key, localStorage.getItem(key)); }
      catch { guestStorageAvailable = false; }
    }
    return memory.get(key) ?? null;
  }

  function write(key: string, raw: string | null) {
    memory.set(key, raw);
    if (!guestStorageAvailable) return;
    try {
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    } catch { guestStorageAvailable = false; }
  }

  async function withLock<T>(operation: () => Promise<T>): Promise<T> {
    if (navigator.locks) return await navigator.locks.request("sajed-cart", operation);
    // Older browsers still serialize operations in this tab.
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  }

  function archived(customerId: string): PendingMerge[] {
    try {
      const entries: unknown = JSON.parse(read(archiveKey(customerId)) ?? "[]");
      return Array.isArray(entries) ? entries.map(entry => decodeMerge(JSON.stringify({ ...entry, version: 1 })))
        .filter((entry): entry is PendingMerge => entry !== null && entry.customerId === customerId && entry.items.length > 0) : [];
    } catch { return []; }
  }

  function archive(draft: PendingMerge) {
    const saved = archived(draft.customerId);
    if (!saved.some(entry => entry.mergeId === draft.mergeId)) {
      write(archiveKey(draft.customerId), JSON.stringify([...saved, draft]));
    }
    clearActiveDraft(draft);
  }

  function archiveActiveDraft() {
    const draft = decodeMerge(read(cartStorageKey));
    if (draft) archive(draft);
  }

  function bindGuestDraft(customerId: string, raw: string) {
    if (decodeMerge(raw)) return;
    const items = readCartIdentities(raw).filter(({ variantId }) =>
      /^[^/\\\p{Cc}]{1,128}$/u.test(variantId) && variantId !== "." && variantId !== ".." && variantId.trim());
    if (!items.length) return;
    const draft = { customerId, mergeId: guestDraftId(raw) ?? newDraftId(), items };
    write(cartStorageKey, JSON.stringify({ version: 1, ...draft }));
  }

  function confirm(draft: PendingMerge) {
    const pending = archived(draft.customerId).filter(entry => entry.mergeId !== draft.mergeId);
    write(archiveKey(draft.customerId), pending.length ? JSON.stringify(pending) : null);
    clearActiveDraft(draft);
  }

  function clearActiveDraft(draft: PendingMerge) {
    const current = decodeMerge(read(cartStorageKey));
    if (current?.mergeId === draft.mergeId && current.customerId === draft.customerId) write(cartStorageKey, null);
  }

  function guestItems(raw: string | null): readonly CartItem[] {
    if (decodeMerge(raw)) return [];
    if (completeCatalogue) return readCart(raw, guestCatalogue);
    const identities = readCartIdentities(raw);
    const known = readCart(writeCart(identities), guestCatalogue);
    const byVariant = new Map(known.map(item => [item.variantId, item]));
    return identities.flatMap(item => guestCatalogue.has(item.variantId) ? byVariant.get(item.variantId) ?? [] : item);
  }

  function restoreGuest() {
    const raw = read(cartStorageKey);
    const items = guestItems(raw);
    if (raw !== null && !decodeMerge(raw)) {
      const unchanged = writeCart(readCartIdentities(raw)) === writeCart(items);
      const mergeId = guestDraftId(raw);
      const saved = items.length && (!unchanged || mergeId) ? encodeGuest(items, unchanged ? mergeId : undefined) : writeCart(items);
      if (saved !== raw) write(cartStorageKey, saved);
    }
    publish({ mode: "guest", items, remote: null, ready: true, persistent: guestStorageAvailable });
  }

  function encodeGuest(items: readonly CartItem[], mergeId = newDraftId()) {
    return JSON.stringify({ version: 1, items, mergeId });
  }

  function setRemote(remote: RemoteCart, error?: string, notice = snapshot.notice) {
    publish({ mode: "customer", items: remote.items, remote, ready: true, persistent: true, error, notice });
  }

  function recordDraftChange(change: LocalAuthChange) {
    const expectedDraft = change.draftIdentity;
    if (!expectedDraft) return;
    // Record receipt ownership in notification order, even if the cart refresh is superseded.
    return withLock(async () => {
      const current = read(cartStorageKey);
      if (current === null || draftIdentity(current) !== expectedDraft) return;
      if (change.kind === "login" && change.customerId) bindGuestDraft(change.customerId, current);
      else archiveActiveDraft();
    });
  }

  async function sync(change?: LocalAuthChange, restartSession = false) {
    const version = ++revision;
    // Auth notifications invalidate older mutations without changing the confirmed checkout owner.
    if (restartSession) authOperationVersion++;
    const previousNotice = change ? undefined : snapshot.notice;
    const verified = resolveSession(restartSession);
    publish(serverCart);
    try {
      await Promise.all([verified, change && recordDraftChange(change)]);
      if (version !== revision) return;
      const generation = session.generation;
      await withLock(async () => {
        if (version !== revision || generation !== session.generation) return;
        if (session.kind === "unknown") {
          publish({ ...serverCart, mode: "error", error: sessionError });
          return;
        }
        if (session.kind === "guest") {
          archiveActiveDraft();
          restoreGuest();
          return;
        }
        const { account } = session;
        if (!account.roles.includes("Customer")) {
          cartFailure(403, generation);
          return;
        }
        const result = await cartRequest();
        if (version !== revision) return;
        if (!result.ok) {
          cartFailure(result.status, generation);
          return;
        }
        let remote = await result.json() as RemoteCart;
        if (version !== revision) return;
        if (remote.customerId !== account.customerId) {
          cartFailure(0, generation);
          return;
        }
        const csrf = remote.csrfToken;
        const draft = decodeMerge(read(cartStorageKey));
        const pending = archived(remote.customerId);
        if (draft?.customerId === remote.customerId && !pending.some(entry => entry.mergeId === draft.mergeId)) pending.push(draft);
        const adjustments: Adjustment[] = [];
        let merged = false;
        for (const entry of pending) {
          try {
            const response = await cartRequest("/merge", "POST", csrf ?? undefined, { mergeId: entry.mergeId, items: entry.items });
            if (response.status === 401 && version === revision) {
              expireSession(generation);
              return;
            }
            if (!response.ok) throw new Error("Merge was rejected");
            const updated = await response.json() as RemoteCart;
            if (updated.customerId !== entry.customerId) throw new Error("Cart owner changed");
            confirm(entry);
            if (version !== revision) return;
            remote = { ...updated, csrfToken: csrf };
            adjustments.push(...remote.adjustments);
            merged = true;
          } catch {
            if (version === revision) setRemote(remote, mergeError, merged ? adjustmentNotice(adjustments) : previousNotice);
            return;
          }
        }
        setRemote(remote, undefined, merged ? adjustmentNotice(adjustments) : previousNotice);
      });
    } catch {
      if (version === revision) publish({ ...serverCart, mode: "error", error: cartError });
    }
  }

  function authChanged(event: Event) { void sync((event as CustomEvent<LocalAuthChange>).detail, true); }
  function onStorage(event: StorageEvent) {
    // Other tabs resolve the current session and can retry drafts already bound to it.
    if (event.key === authChangeStorageKey) void sync(undefined, true);
    else if ((event.key === cartStorageKey || event.key === null) && snapshot.mode === "guest") {
      void withLock(async () => { if (snapshot.mode === "guest") restoreGuest(); });
    }
  }
  function whenVisible() {
    if (document.visibilityState === "visible") void sync();
  }
  function onPageShow(event: PageTransitionEvent) { if (event.persisted) void sync(); }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      window.addEventListener(authChangeEvent, authChanged);
      window.addEventListener("storage", onStorage);
      window.addEventListener("pageshow", onPageShow);
      document.addEventListener("visibilitychange", whenVisible);
      void sync();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size) return;
      ++revision;
      authOperationVersion++;
      profileRequest?.controller.abort();
      profileRequest = undefined;
      window.removeEventListener(authChangeEvent, authChanged);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }

  function register(entries: readonly CartMerchandise[], complete = false) {
    if (complete) guestCatalogue.clear();
    for (const entry of entries) guestCatalogue.set(entry.variantId, entry);
    completeCatalogue ||= complete;
    if (snapshot.mode === "guest") {
      void withLock(async () => { if (snapshot.mode === "guest") restoreGuest(); });
    } else if (snapshot.mode === "customer") publish({ ...snapshot });
  }

  async function update(guest: (items: readonly CartItem[]) => readonly CartItem[] | null, path: string, method: string, body?: object) {
    const version = revision;
    return withLock(async () => {
      if (version !== revision) return null;
      if (snapshot.mode === "guest") {
        const raw = read(cartStorageKey);
        const draft = decodeMerge(raw);
        if (draft) archive(draft);
        const items = guest(guestItems(draft ? null : raw));
        if (!items) return null;
        write(cartStorageKey, items.length ? encodeGuest(items) : writeCart(items));
        restoreGuest();
        return cartTotals(items, guestCatalogue).quantity;
      }
      const current = snapshot.remote;
      if (!current?.csrfToken) return null;
      const generation = session.generation;
      try {
        const response = await cartRequest(path, method, current.csrfToken, body);
        if (revision !== version) return null;
        if (response.status === 401 || response.status === 403) {
          cartFailure(response.status, generation);
          return null;
        }
        if (!response.ok) {
          const problem = await response.json().catch(() => null) as { detail?: string; code?: string } | null;
          if (revision !== version) return null;
          const message = problem?.detail ?? cartError;
          if (response.status === 400 || response.status === 404 || response.status === 409) {
            const refreshed = await cartRequest();
            if (version !== revision) return null;
            if (refreshed.status === 401 || refreshed.status === 403) {
              cartFailure(refreshed.status, generation);
              return null;
            }
            const cart = refreshed.ok ? await refreshed.json() as RemoteCart : null;
            if (revision !== version) return null;
            if (cart?.customerId === current.customerId) setRemote(cart, message);
            else publish({ ...serverCart, mode: "error", error: message });
          } else setRemote(current, message);
          return null;
        }
        const cart = await response.json() as RemoteCart;
        if (revision !== version) return null;
        if (cart.customerId !== current.customerId) {
          ++revision;
          publish({ ...serverCart, mode: "error", error: cartError });
          return null;
        }
        setRemote({ ...cart, csrfToken: current.csrfToken });
        return cart.quantity;
      } catch {
        if (revision === version) setRemote(current, cartError);
        return null;
      }
    });
  }

  function maximum(variantId: string) {
    const remote = snapshot.remote;
    if (!remote) return cartQuantityLimit(snapshot.items, guestCatalogue, variantId);
    const line = remote.items.find(item => item.variantId === variantId);
    const product = line ?? guestCatalogue.get(variantId);
    if (!product || product.priceCents === null) return 0;
    const used = remote.subtotalCents - (line?.subtotalCents ?? 0);
    return Math.min(product.stock, product.priceCents === 0 ? Number.MAX_SAFE_INTEGER : Math.floor((Number.MAX_SAFE_INTEGER - used) / product.priceCents));
  }

  return {
    subscribe, getSnapshot: () => snapshot, inventory: guestCatalogue, register, maximum, retry: () => sync(), expireSession,
    beginAuthOperation() {
      const version = ++authOperationVersion;
      return () => version === authOperationVersion;
    },
    checkoutUnauthorized(cart: RemoteCart, generation: number) {
      if (snapshot.remote === cart) expireSession(generation);
    },
    captureDraftIdentity: () => draftIdentity(read(cartStorageKey)),
    add: (variantId: string, quantity: number) => update(
      items => addCartItem(items, guestCatalogue, variantId, quantity), "/items", "POST", { variantId, quantity }),
    changeQuantity: (variantId: string, quantity: number, expectedQuantity: number) => update(
      items => changeCartQuantity(items, guestCatalogue, variantId, quantity), `/items/${encodeURIComponent(variantId)}`, "PATCH", { quantity, expectedQuantity }),
    remove: (variantId: string) => update(items => removeCartItem(items, variantId), `/items/${encodeURIComponent(variantId)}`, "DELETE"),
    clear: () => update(() => [], "", "DELETE"),
  };
}
