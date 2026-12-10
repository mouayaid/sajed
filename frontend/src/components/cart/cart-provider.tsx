"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { cartTotals } from "@/lib/cart";
import { createCartStore, serverCart } from "./cart-store";

const CartContext = createContext<ReturnType<typeof createCartStore> | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createCartStore);
  return <CartContext value={store}>{children}</CartContext>;
}

export function useCart() {
  const store = useContext(CartContext);
  if (!store) throw new Error("CartProvider is required.");
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => serverCart);
  const totals = snapshot.remote ?? cartTotals(snapshot.items, store.inventory);
  return { ...snapshot, quantity: totals.quantity, subtotalCents: totals.subtotalCents, ...store };
}
