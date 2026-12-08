"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  addCartItem, cartStorageKey, cartTotals, changeCartQuantity, readCart, removeCartItem, writeCart,
  type CartItem, type CartMerchandise,
} from "@/lib/cart";

interface CartSnapshot {
  readonly items: readonly CartItem[];
  readonly ready: boolean;
  readonly persistent: boolean;
}

const serverSnapshot: CartSnapshot = { items: [], ready: false, persistent: true };

function createCartStore(catalogue: readonly CartMerchandise[]) {
  const inventory = new Map(catalogue.map((entry) => [entry.variantId, entry]));
  const listeners = new Set<() => void>();
  let snapshot = serverSnapshot;
  let lastRead: string | null = null;

  function publish(next: CartSnapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function persist(raw: string): boolean {
    try {
      window.localStorage.setItem(cartStorageKey, raw);
      lastRead = raw;
      return true;
    } catch {
      return false;
    }
  }

  function restore() {
    try {
      const raw = window.localStorage.getItem(cartStorageKey);
      if (snapshot.ready && snapshot.persistent && raw === lastRead) return;
      lastRead = raw;
      const items = readCart(raw, inventory.size ? inventory : undefined);
      const cleaned = writeCart(items);
      const persistent = raw === null || raw === cleaned || persist(cleaned);
      publish({ items, ready: true, persistent });
    } catch {
      publish({ ...snapshot, ready: true, persistent: false });
    }
  }

  function onStorage(event: StorageEvent) {
    if (event.key === cartStorageKey || event.key === null) restore();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      if (snapshot.persistent) restore();
      window.addEventListener("storage", onStorage);
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) window.removeEventListener("storage", onStorage);
    };
  }

  type LockManagerLike = { request<T>(name: string, callback: () => Promise<T>): Promise<T> };

  async function withMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    const locks = (typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManagerLike }).locks : undefined);
    // Web Locks serializes read-modify-write operations across same-origin tabs.
    // Browsers without it use the latest synchronous storage read, but cannot provide atomic cross-tab guarantees.
    if (locks) return locks.request("sajed-cart", operation);
    return operation();
  }

  async function update(operation: (items: readonly CartItem[]) => readonly CartItem[] | null): Promise<number | null> {
    return withMutationLock(async () => {
      let items = snapshot.items;
      let persistent = snapshot.persistent;
      if (persistent) {
        try {
          const raw = window.localStorage.getItem(cartStorageKey);
          items = readCart(raw, inventory.size ? inventory : undefined);
        } catch {
          persistent = false;
        }
      }
      const next = operation(items);
      if (!next) return null;

      if (persistent) persistent = persist(writeCart(next));
      publish({ items: next, ready: true, persistent });
      return cartTotals(next, inventory).quantity;
    });
  }

  return {
    inventory,
    subscribe,
    getSnapshot: () => snapshot,
    register: (entries: readonly CartMerchandise[], complete = false) => {
      const known = new Set(entries.map((entry) => entry.variantId));
      entries.forEach((entry) => inventory.set(entry.variantId, entry));
      if (!snapshot.ready) return;
      const knownItems = snapshot.items.filter((item) => known.has(item.variantId));
      const sanitized = readCart(writeCart(knownItems), new Map(entries.map((entry) => [entry.variantId, entry])));
      const next = complete ? sanitized : [
        ...snapshot.items.filter((item) => !known.has(item.variantId)),
        ...sanitized,
      ];
      if (snapshot.persistent && writeCart(next) !== writeCart(snapshot.items)) persist(writeCart(next));
      publish({ ...snapshot, items: next });
    },
    add: (variantId: string, quantity: number) => update((items) => addCartItem(items, inventory, variantId, quantity)),
    changeQuantity: (variantId: string, quantity: number) => update((items) => changeCartQuantity(items, inventory, variantId, quantity)),
    remove: (variantId: string) => update((items) => removeCartItem(items, variantId)),
    clear: () => update(() => []),
  };
}

const CartContext = createContext<ReturnType<typeof createCartStore> | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createCartStore([]));
  return <CartContext value={store}>{children}</CartContext>;
}

export function useCart() {
  const store = useContext(CartContext);
  if (!store) throw new Error("CartProvider is required.");
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => serverSnapshot);
  return { ...snapshot, ...cartTotals(snapshot.items, store.inventory), ...store };
}
