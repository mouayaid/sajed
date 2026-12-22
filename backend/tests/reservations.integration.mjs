import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

const delivery = {
  firstName: 'Test', lastName: 'Muster', street: 'Beispielstraße', houseNumber: '5',
  postalCode: '01067', city: 'Dresden', country: 'DE',
};
const details = { email: 'reservation@example.test', delivery };

async function until(check, context) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await delay(75);
  }
  assert.fail(context);
}

async function holdDatabaseLock(container, statement) {
  const process = spawn('docker', ['exec', '-i', container, 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1',
    '-U', 'sajed', '-d', 'sajed'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const closed = new Promise((resolve, reject) => {
    process.once('error', reject);
    process.once('close', resolve);
  });
  const lines = createInterface({ input: process.stdout });
  const ready = new Promise(resolve => {
    lines.on('line', line => { if (line === 'review-lock-ready') resolve(); });
  });
  process.stdin.write(`BEGIN; ${statement}; SELECT 'review-lock-ready';\n`);
  await Promise.race([ready, closed.then(() => assert.fail('Could not acquire database fixture lock'))]);
  return async () => {
    if (!process.stdin.writableEnded) process.stdin.end('COMMIT;\n');
    assert.equal(await closed, 0);
  };
}

export async function reservationChecks({ Client, email, mailDir, origin, peerOrigin, peer, server, sql,
  fixtureId, password, readToken, container }) {
  const variants = ['last', 'shared', 'other'].map(name => `reservation-${name}-${fixtureId}`);
  const [last, shared, other] = variants;
  const users = ['order-a', 'order-b'].map(email);
  const ownerFilter = `"CustomerId" IN (SELECT "Id" FROM "AspNetUsers" WHERE "Email" IN ('${users.join("','")}'))`;
  const cleanupTrigger = `reservation_cleanup_${fixtureId.replaceAll('-', '')}`;
  await server.start(email('admin'));
  await peer.start();
  async function account(address, host = origin, create = true) {
    const client = new Client(host);
    if (create) {
      const csrf = await client.csrf();
      await client.request('auth/register', 202, { data: { email: address, password }, token: csrf });
      const token = await readToken(mailDir, address, 'Bestätigungs-Token');
      await client.request('auth/confirm-email', 200, { data: { email: address, token }, token: csrf });
    }
    await client.request('auth/login', 200, { data: { email: address, password }, token: await client.csrf() });
    const token = await client.csrf();
    return { client, token, id: (await client.request('auth/me', 200)).body.customerId };
  }
  const [a, b] = await Promise.all([account(users[0]), account(users[1], peerOrigin)]);
  const admin = await account(email('admin'), origin, false);
  const place = (user, key, data, status) => user.client.request('orders', status, {
    data, token: user.token, headers: { 'idempotency-key': key },
  });
  const recover = (user, key, status = 200) => user.client.request('orders/recovery', status, { headers: { 'idempotency-key': key } });
  const cancel = (user, number, status = 200, token = user.token) =>
    user.client.request(`orders/${number}/cancel`, status, { token, method: 'POST' });
  const add = (user, variantId, quantity = 1) => user.client.request('cart/items', 200, { token: user.token, data: { variantId, quantity } });
  const clear = user => user.client.request('cart', 200, { token: user.token, method: 'DELETE' });
  const review = async user => ({ ...details,
    cartVersion: (await user.client.request('checkout/validate', 200, { data: details, token: user.token })).body.cartVersion,
  });
  const physical = variant => sql(`SELECT "StockQuantity" FROM "ProductVariants" WHERE "Id"='${variant}';`);
  const catalogue = async variant => (await a.client.request(`catalogue/products/${variant}`, 200)).body.variants[0].stockQuantity;
  const orderStatus = number => sql(`SELECT "Status" FROM "Orders" WHERE "OrderNumber"='${number}';`);
  const due = number => sql(`UPDATE "Orders" SET "CreatedAt"=clock_timestamp()-interval '16 minutes',
    "ReservationExpiresAt"=clock_timestamp()-interval '1 second' WHERE "OrderNumber"='${number}';`);
  const reservationCount = number => sql(`SELECT count(*) FROM "InventoryReservations" r JOIN "Orders" o
    ON o."Id"=r."OrderId" WHERE o."OrderNumber"='${number}';`);
  const anonymous = new Client(origin);

  try {
    sql(variants.map((id, index) => `
      INSERT INTO "Products" ("Id", "Name", "Slug", "Status", "ShortDescription", "Description", "IsFeatured", "CreatedAt", "UpdatedAt")
        VALUES ('${id}', 'Reservation Testartikel', '${id}', 'published', '', '', false, now(), now());
      INSERT INTO "ProductVariants" ("Id", "ProductId", "Sku", "PriceCents", "StockQuantity", "IsActive", "IsDefault")
        VALUES ('${id}', '${id}', '${id}', ${210 + index}, ${index === 2 ? 3 : 1}, true, true);
      `).join('\n'));

    await Promise.all([add(a, last), add(b, last)]);
    const requests = await Promise.all([review(a), review(b)]);
    const keys = [randomUUID(), randomUUID()];
    const results = await Promise.all([a, b].map((user, index) => place(user, keys[index], requests[index], [201, 409])));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
    const win = results.findIndex(result => result.status === 201);
    const winner = [a, b][win], loser = [a, b][1 - win];
    const first = results[win].body;
    assert.equal(results[1 - win].body.code, 'cart_invalid');
    assert.equal(results[1 - win].body.issues[0].code, 'out-of-stock');
    assert.equal(reservationCount(first.orderNumber), '1');
    assert.equal(first.reservation.status, 'active');
    assert.equal(Date.parse(first.reservation.expiresAt) - Date.parse(first.createdAt), 15 * 60 * 1000);
    assert.equal(physical(last), '1');
    assert.equal(await catalogue(last), 0);
    const filtered = (await a.client.request(`catalogue/products?q=${last}&inStockOnly=true`, 200)).body;
    assert.equal(filtered.totalItems, 0);
    for (const user of [a, b]) {
      const cart = (await user.client.request('cart', 200)).body;
      assert.equal(cart.items[0].quantity, 1);
      assert.equal(cart.items[0].stock, 0);
      assert.equal((await user.client.request('checkout', 200)).body.issues[0].code, 'out-of-stock');
    }
    const replay = (await place(winner, keys[win], requests[win], 200)).body;
    assert.equal(replay.reservation.expiresAt, first.reservation.expiresAt);
    assert.equal((await recover(winner, keys[win])).body.orderNumber, first.orderNumber);
    await recover(loser, keys[win], 404);
    await anonymous.request('orders/recovery', 401, { headers: { 'idempotency-key': keys[win] } });
    await recover(admin, keys[win], 403);
    const active = await place(winner, randomUUID(), requests[win], 409);
    assert.equal(active.body.code, 'active_order');
    assert.equal(active.body.orderNumber, first.orderNumber);
    console.log('PASS: last unit across two API instances, authoritative stock and filtering, replay and private recovery');

    await cancel(loser, first.orderNumber, 404);
    await cancel(admin, first.orderNumber, 403);
    await anonymous.request(`orders/${first.orderNumber}/cancel`, 401, { method: 'POST' });
    await cancel(winner, first.orderNumber, 400, null);
    // Remove cart references inside the same failed SQL transaction to test the reservation FK.
    assert.throws(() => sql(`BEGIN; DELETE FROM "ShoppingCartItems" WHERE "VariantId"='${last}';
      DELETE FROM "ProductVariants" WHERE "Id"='${last}'; COMMIT;`), /InventoryReservations/);
    const releaseOrder = await holdDatabaseLock(container, `SELECT "Id" FROM "Orders" WHERE "OrderNumber"='${first.orderNumber}' FOR UPDATE`);
    const cancelling = cancel(winner, first.orderNumber);
    try {
      await until(() => sql(`SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%OrderNumber%FOR UPDATE%';`) !== '0',
        'Cancellation did not wait on its order');
      assert.equal((await place(loser, keys[1 - win], requests[1 - win], 409)).body.code, 'cart_invalid');
    } finally { await releaseOrder(); }
    assert.equal((await cancelling).body.reservation.status, 'released');
    assert.equal((await cancel(winner, first.orderNumber)).body.status, 'cancelled');
    assert.equal((await place(winner, keys[win], requests[win], 200)).body.status, 'cancelled');
    assert.equal(await catalogue(last), 1);
    const next = (await place(loser, keys[1 - win], requests[1 - win], 201)).body;
    assert.equal(physical(last), '1');
    // A physical stock correction below active reservations must not break reads.
    sql(`UPDATE "ProductVariants" SET "StockQuantity"=0 WHERE "Id"='${last}';`);
    try {
      assert.equal(sql(`SELECT sajed_available_stock('${last}', 0, clock_timestamp());`), '0');
      assert.equal(await catalogue(last), 0);
      assert.equal((await a.client.request(`catalogue/products?q=${last}&availability=out-of-stock`, 200)).body.totalItems, 1);
      assert.equal((await loser.client.request('cart', 200)).body.items[0].stock, 0);
      assert.equal((await loser.client.request(`orders/${next.orderNumber}`, 200)).body.reservation.status, 'active');
    } finally {
      sql(`UPDATE "ProductVariants" SET "StockQuantity"=1 WHERE "Id"='${last}';`);
    }
    console.log('PASS: cancellation role, CSRF and isolation, restrictive variant FK and concurrent release, oversold stock clamped');

    sql(`CREATE FUNCTION "${cleanupTrigger}"() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'Transient expiry fixture'; END; $$;
      CREATE TRIGGER "${cleanupTrigger}" BEFORE UPDATE ON "Orders" FOR EACH ROW
      WHEN (NEW."OrderNumber" = '${next.orderNumber}' AND NEW."Status" = 'Expired') EXECUTE FUNCTION "${cleanupTrigger}"();`);
    try {
      due(next.orderNumber);
      assert.equal(orderStatus(next.orderNumber), 'PendingPayment');
      const boundary = sql(`SELECT sajed_available_stock('${last}', 1, "ReservationExpiresAt" - interval '1 microsecond'),
        sajed_available_stock('${last}', 1, "ReservationExpiresAt") FROM "Orders" WHERE "OrderNumber"='${next.orderNumber}';`);
      assert.equal(boundary, '0|1');
      assert.equal(await catalogue(last), 1);
      assert.equal((await recover(loser, keys[1 - win])).body.status, 'expired');
      assert.equal((await place(loser, keys[1 - win], requests[1 - win], 200)).body.reservation.status, 'expired');
      assert.equal((await place(winner, randomUUID(), await review(winner), 201)).body.reservation.isReserved, true);
      assert.equal(await catalogue(last), 0);
    } finally {
      sql(`DROP TRIGGER "${cleanupTrigger}" ON "Orders"; DROP FUNCTION "${cleanupTrigger}"();`);
    }
    assert.equal((await cancel(loser, next.orderNumber)).body.status, 'expired');
    await until(() => orderStatus(next.orderNumber) === 'Expired', 'Overdue order did not become terminal');
    const newOrder = sql(`SELECT "OrderNumber" FROM "Orders" WHERE "CustomerId"='${winner.id}' AND "Status"='PendingPayment';`);
    await cancel(winner, newOrder);
    console.log('PASS: exact expiry boundary before cleanup, available inventory reuse, terminal replay and cancellation race');

    await Promise.all([clear(a), clear(b)]);
    await Promise.all([add(a, shared), add(b, other)]);
    const separate = await Promise.all([a, b].map(async user => (await place(user, randomUUID(), await review(user), 201)).body));
    await Promise.all(separate.map((order, index) => cancel([a, b][index], order.orderNumber)));
    await Promise.all([add(a, other), add(b, shared)]); // Opposite cart insertion order.
    const overlapping = await Promise.all([review(a), review(b)]);
    const multi = await Promise.all([a, b].map((user, index) => place(user, randomUUID(), overlapping[index], [201, 409])));
    assert.deepEqual(multi.map(result => result.status).sort(), [201, 409]);
    const combined = multi.find(result => result.status === 201).body;
    assert.equal(reservationCount(combined.orderNumber), '2');
    assert.equal(await catalogue(other), 2); // The losing order never reserved its other line.
    await cancel(multi[0].status === 201 ? a : b, combined.orderNumber);

    const oneOwner = await Promise.all([randomUUID(), randomUUID()].map(key => place(a, key, overlapping[0], [201, 409])));
    assert.deepEqual(oneOwner.map(result => result.status).sort(), [201, 409]);
    assert.equal(oneOwner.find(result => result.status === 409).body.code, 'active_order');
    const restartOrder = oneOwner.find(result => result.status === 201).body;
    await server.stop();
    await peer.stop();
    due(restartOrder.orderNumber);
    await Promise.all([server.start(), peer.start()]);
    await until(() => orderStatus(restartOrder.orderNumber) === 'Expired', 'Restart did not expire the overdue order');
    assert.equal(reservationCount(restartOrder.orderNumber), '2');
    assert.equal(await catalogue(shared), 1);
    assert.equal(await catalogue(other), 3);
    console.log('PASS: different and overlapping variants, atomic multi-line orders, one order per owner and multi-instance restart cleanup');

    const initial = await review(a);
    const gate = await holdDatabaseLock(container, `SELECT "Id" FROM "ProductVariants" WHERE "Id"='${shared}' FOR NO KEY UPDATE`);
    const creating = place(a, randomUUID(), initial, 201);
    let editing;
    try {
      await until(() => sql(`SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%ProductVariants%NO KEY UPDATE%';`) !== '0',
        'Order did not wait for the variant lock');
      editing = clear(a);
      await until(() => sql(`SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%ShoppingCarts%FOR UPDATE%';`) !== '0',
        'Cart mutation did not wait for the order cart lock');
    } finally { await gate(); }
    const beforeCartEdit = (await creating).body;
    assert.equal(beforeCartEdit.items.length, 2);
    assert.equal((await editing).body.items.length, 0);
    await cancel(a, beforeCartEdit.orderNumber);
    console.log('PASS: concurrent cart mutation follows the atomic order snapshot');
  } finally {
    await peer.stop();
    await server.stop();
    sql(`BEGIN;
      DROP TRIGGER IF EXISTS "${cleanupTrigger}" ON "Orders";
      DROP FUNCTION IF EXISTS "${cleanupTrigger}"();
      DELETE FROM "InventoryReservations" WHERE "OrderId" IN (SELECT "Id" FROM "Orders" WHERE ${ownerFilter});
      DELETE FROM "Orders" WHERE ${ownerFilter};
      DELETE FROM "ShoppingCartItems" WHERE ${ownerFilter};
      DELETE FROM "Products" WHERE "Id" IN ('${variants.join("','")}');
      COMMIT;`);
  }
}
