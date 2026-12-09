"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function AuthFields({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);

  return <>
    {!ready && <p>Dieses Formular benötigt JavaScript.</p>}
    <fieldset disabled={!ready} className="grid min-w-0 gap-4">
      {children}
    </fieldset>
  </>;
}
