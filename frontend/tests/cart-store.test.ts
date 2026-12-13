import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate as flushTasks } from "node:timers/promises";
import { createCartStore } from "../src/components/cart/cart-store";
import { announceAuthChange, authChangeStorageKey } from "../src/lib/auth-change";
import { cartStorageKey } from "../src/lib/cart";

const items = [{ variantId: "var_0801", quantity: 2 }];
const draft = { mergeId: "b8ed8119-6cd8-4c23-923e-aa2d58c15b57", items };
const archiveKey = `${cartStorageKey}.pending.A`;
const newVariant = { variantId: "var_0802", slug: "guertel", name: "Gürtel", image: null, options: [], priceCents: 1990, stock: 5 };

function cart(customerId: string, quantity = 0) {
  return Response.json({
    customerId, items: quantity ? items : [], quantity, subtotalCents: quantity * 1990,
    adjustments: [], csrfToken: `csrf-${customerId}`,
  });
}

function browser(t: TestContext, {
  initialGet, loseFirstAcknowledgment = false, startsWithDraft = true, webLocks = true, holdMerge,
}: {
  initialGet?: () => Promise<Response>;
  loseFirstAcknowledgment?: boolean;
  startsWithDraft?: boolean;
  webLocks?: boolean;
  holdMerge?: (response: Response) => Promise<Response>;
} = {}) {
  const storage = new Map<string, string>();
  if (startsWithDraft) storage.set(cartStorageKey, JSON.stringify({ version: 1, ...draft }));
  const calls: { customerId: string; draft: typeof draft }[] = [];
  const cartReads: (string | null)[] = [];
  const receipts = new Map<string, Set<string>>();
  const quantities = new Map<string, number>();
  let owner: string | null = null;
  let firstGet = initialGet;
  let queue = Promise.resolve();
  const globals = {
    window: new EventTarget(),
    document: new EventTarget(),
    navigator: webLocks ? { locks: { request(_name: string, callback: () => Promise<void>) {
      queue = queue.then(callback);
      return queue;
    } } } : {},
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  };
  const originalGlobals = Object.entries(globals).map(([key, value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    return { key, descriptor };
  });
  t.mock.method(globalThis, "fetch", async (path: string, options: RequestInit) => {
    if (path === "/api/auth/me") {
      const customerId = firstGet ? "A" : owner;
      return customerId
        ? Response.json({ customerId, email: `${customerId}@example.test`, roles: ["Customer"] })
        : new Response(null, { status: 401 });
    }
    if (path === "/api/cart" && firstGet) {
      const get = firstGet;
      firstGet = undefined;
      return get();
    }
    if (path === "/api/cart") cartReads.push(owner);
    if (!owner) return new Response(null, { status: 401 });
    if (path === "/api/cart/merge") {
      assert.equal(new Headers(options.headers).get("x-csrf-token"), `csrf-${owner}`);
      const request = JSON.parse(String(options.body)) as typeof draft;
      calls.push({ customerId: owner, draft: request });
      const seen = receipts.get(owner) ?? new Set<string>();
      if (!seen.has(request.mergeId)) {
        const added = request.items.reduce((total, item) => total + item.quantity, 0);
        quantities.set(owner, (quantities.get(owner) ?? 0) + added);
        seen.add(request.mergeId);
        receipts.set(owner, seen);
      }
      if (loseFirstAcknowledgment && calls.length === 1) return new Response(null, { status: 503 });
      if (holdMerge && calls.length === 1) return holdMerge(cart(owner, quantities.get(owner)));
    }
    return cart(owner, quantities.get(owner));
  });

  function inTab<T>(target: EventTarget, action: () => T): T {
    const previous = globalThis.window;
    Object.defineProperty(globalThis, "window", { value: target });
    try { return action(); }
    finally { Object.defineProperty(globalThis, "window", { value: previous }); }
  }

  const closeTabs: (() => void)[] = [];
  function openTab() {
    const target = new EventTarget();
    const store = createCartStore();
    const publishedOwners: string[] = [];
    const unsubscribe = inTab(target, () => store.subscribe(() => {
      const remote = store.getSnapshot().remote;
      if (remote) publishedOwners.push(remote.customerId);
    }));
    closeTabs.push(() => inTab(target, unsubscribe));
    return {
      store, publishedOwners,
      switchAccount(customerId: string | null, identity = store.captureDraftIdentity()) {
        owner = customerId;
        inTab(target, () => announceAuthChange(customerId ? { kind: "login", customerId } : { kind: "logout" }, identity));
        return storage.get(authChangeStorageKey) ?? null;
      },
      notifyAuth(newValue: string | null) {
        target.dispatchEvent(Object.assign(new Event("storage"), { key: authChangeStorageKey, newValue }));
      },
    };
  }

  const primary = openTab();
  t.after(() => {
    for (const close of closeTabs) close();
    for (const { key, descriptor } of originalGlobals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  return {
    ...primary, openTab, storage, calls, cartReads,
    async settled() {
      let current;
      do {
        // Let the mocked profile fetch and its JSON body enqueue their cart work.
        await flushTasks();
        current = queue;
        await current;
        await flushTasks();
      } while (current !== queue);
    },
    async holdCartLock() {
      const acquired = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      queue = queue.then(async () => {
        acquired.resolve();
        await release.promise;
      });
      await acquired.promise;
      return release.resolve;
    },
  };
}

for (const oldResponse of ["guest", "customer"] as const) {
  test(`keeps A's guest draft through queued login, logout and account switch with a delayed ${oldResponse} response`, async t => {
    const entered = Promise.withResolvers<void>();
    const held = Promise.withResolvers<Response>();
    const session = browser(t, { initialGet() {
      entered.resolve();
      return held.promise;
    } });
    await entered.promise;

    session.switchAccount("A");
    session.switchAccount(null);
    session.switchAccount("B");
    held.resolve(oldResponse === "guest" ? new Response(null, { status: 401 }) : cart("A", 2));
    await session.settled();

    assert.deepEqual(session.publishedOwners, ["B"]);
    assert.equal(session.store.getSnapshot().remote?.quantity, 0);
    assert.deepEqual(session.calls, []);
    assert.equal(session.storage.has(cartStorageKey), false);
    assert.deepEqual(JSON.parse(session.storage.get(archiveKey) ?? "null"), [{ customerId: "A", ...draft }]);

    session.switchAccount(null);
    session.switchAccount("A");
    await session.settled();

    assert.deepEqual(session.publishedOwners, ["B", "A"]);
    assert.deepEqual(session.calls, [{ customerId: "A", draft }]);
    assert.equal(session.store.getSnapshot().remote?.quantity, 2);
    assert.equal(session.storage.has(archiveKey), false);
  });
}

test("reuses the bound draft after a lost acknowledgment and clears it after retry", async t => {
  const session = browser(t, { loseFirstAcknowledgment: true });
  await session.settled();
  assert.deepEqual(session.store.getSnapshot().items, items);

  session.switchAccount("A");
  await session.settled();
  assert.ok(session.store.getSnapshot().error);
  assert.deepEqual(JSON.parse(session.storage.get(cartStorageKey) ?? "null"), {
    version: 1, customerId: "A", ...draft,
  });

  await session.store.retry();
  assert.deepEqual(session.calls, [{ customerId: "A", draft }, { customerId: "A", draft }]);
  assert.equal(session.store.getSnapshot().remote?.quantity, 2);
  assert.equal(session.store.getSnapshot().error, undefined);
  assert.equal(session.storage.has(cartStorageKey), false);
});

test("replayed cross-tab auth notifications leave a fresh guest draft available for the next login", async t => {
  const session = browser(t, { startsWithDraft: false });
  const otherTab = session.openTab();
  await session.settled();

  const loginA = session.switchAccount("A");
  await session.settled();
  const logoutA = session.switchAccount(null);
  await session.settled();
  session.store.register([newVariant]);
  assert.equal(await session.store.add(newVariant.variantId, 1), 1);
  const fresh = JSON.parse(session.storage.get(cartStorageKey) ?? "null");

  for (const event of [loginA, logoutA, loginA, logoutA]) otherTab.notifyAuth(event);
  await session.settled();
  assert.deepEqual(fresh.items, [{ variantId: newVariant.variantId, quantity: 1 }]);
  assert.equal(fresh.customerId, undefined);
  assert.deepEqual(JSON.parse(session.storage.get(cartStorageKey) ?? "null"), fresh);
  assert.deepEqual(otherTab.store.getSnapshot().items, fresh.items);
  assert.equal(session.storage.has(archiveKey), false);

  otherTab.switchAccount("B");
  await session.settled();
  otherTab.notifyAuth(loginA);
  otherTab.notifyAuth(logoutA);
  await session.settled();
  assert.equal(otherTab.store.getSnapshot().remote?.customerId, "B");
  assert.equal(otherTab.store.getSnapshot().remote?.quantity, 1);
  assert.equal(session.storage.has(cartStorageKey), false);

  otherTab.switchAccount("A");
  await session.settled();
  assert.equal(otherTab.store.getSnapshot().remote?.quantity, 0);
  assert.deepEqual(session.calls, [{ customerId: "B", draft: { mergeId: fresh.mergeId, items: fresh.items } }]);
});

test("a delayed originating login can bind only the draft captured before its request", async t => {
  const session = browser(t);
  const guestTab = session.openTab();
  await session.settled();
  const previous = session.store.captureDraftIdentity();
  assert.equal(previous, draft.mergeId);

  guestTab.store.register([newVariant]);
  assert.equal(await guestTab.store.add(newVariant.variantId, 1), 3);
  const fresh = session.storage.get(cartStorageKey);
  assert.ok(fresh);
  assert.notEqual(guestTab.store.captureDraftIdentity(), previous);

  session.switchAccount("A", previous);
  await session.settled();
  assert.equal(session.store.getSnapshot().remote?.quantity, 0);
  assert.equal(session.calls.length, 0);
  assert.equal(session.storage.get(cartStorageKey), fresh);

  session.switchAccount(null);
  await session.settled();
  session.switchAccount("B");
  await session.settled();
  assert.equal(session.store.getSnapshot().remote?.quantity, 3);
  assert.equal(session.calls[0]?.customerId, "B");
  assert.equal(session.storage.has(cartStorageKey), false);
});

test("a late merge acknowledgment clears only its own draft when tabs have independent fallback locks", async t => {
  const sent = Promise.withResolvers<Response>();
  const acknowledged = Promise.withResolvers<Response>();
  const session = browser(t, { webLocks: false, holdMerge(response) {
    sent.resolve(response);
    return acknowledged.promise;
  } });
  const guestTab = session.openTab();
  await Promise.all([session.store.retry(), guestTab.store.retry()]);

  session.switchAccount("A");
  const oldResponse = await sent.promise;
  session.notifyAuth(guestTab.switchAccount(null));
  await guestTab.store.retry();
  assert.deepEqual(JSON.parse(session.storage.get(archiveKey) ?? "null"), [{ customerId: "A", ...draft }]);
  guestTab.store.register([newVariant]);
  assert.equal(await guestTab.store.add(newVariant.variantId, 1), 1);
  const fresh = session.storage.get(cartStorageKey);
  assert.ok(fresh);

  acknowledged.resolve(oldResponse);
  await session.store.retry();
  assert.equal(session.storage.has(archiveKey), false);
  assert.equal(session.storage.get(cartStorageKey), fresh);
  assert.equal(session.store.getSnapshot().mode, "guest");
  assert.deepEqual(session.store.getSnapshot().items, [{ variantId: newVariant.variantId, quantity: 1 }]);
  assert.deepEqual(session.publishedOwners, []);
  assert.deepEqual(session.calls, [{ customerId: "A", draft }]);
});

test("only the latest confirmed owner reads or merges when authentication changes while waiting for the cart lock", async t => {
  const session = browser(t);
  await session.settled();
  const release = await session.holdCartLock();
  try {
    session.switchAccount("A", null);
    await flushTasks();
    assert.equal(session.store.getSnapshot().checkingSession, false);
    assert.equal(session.store.getSnapshot().session.kind, "authenticated");
    assert.deepEqual(session.cartReads, []);

    session.switchAccount("B");
    await flushTasks();
    const confirmed = session.store.getSnapshot().session;
    assert.equal(confirmed.kind === "authenticated" && confirmed.account.customerId, "B");
    assert.deepEqual(session.cartReads, []);
  } finally {
    release();
  }
  await session.settled();
  assert.deepEqual(session.cartReads, ["B"]);
  assert.deepEqual(session.calls, [{ customerId: "B", draft }]);
  assert.equal(session.store.getSnapshot().remote?.customerId, "B");
  assert.equal(session.storage.has(cartStorageKey), false);
});

test("same-customer authentication supersedes pending auth operations without changing checkout ownership", async t => {
  const session = browser(t);
  const login = session.switchAccount("A");
  await session.settled();
  const confirmedGeneration = session.store.getSnapshot().session.generation;
  const isCurrent = session.store.beginAuthOperation();

  await session.store.retry();
  assert.equal(isCurrent(), true);
  session.notifyAuth(login);
  assert.equal(isCurrent(), false);
  await session.settled();
  assert.equal(session.store.getSnapshot().session.generation, confirmedGeneration);
  assert.equal(session.store.getSnapshot().remote?.customerId, "A");
});
