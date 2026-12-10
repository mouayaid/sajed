import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function cartChecks({ Client, email, mailDir, origin, readToken, server, sql, fixtureId }) {
  const product = `cart-product-${fixtureId}`;
  const draft = `cart-draft-${fixtureId}`;
  const first = `${product}-a`;
  const second = `${product}-b`;
  const inactive = `${product}-inactive`;
  const soldOut = `${product}-sold-out`;
  const hidden = `${draft}-a`;
  const missing = `${product}-missing`;
  const password = 'Cart-regression-Initial-42!';
  const addresses = [email('cart-a'), email('cart-b')];
  const lines = cart => new Map(cart.items.map(item => [item.variantId, item]));

  await server.start(email('admin'));
  assert.equal(sql(`SELECT count(*) FROM "Products" WHERE "Id" IN ('${product}', '${draft}');`), '0');
  try {
    sql(`BEGIN;
      INSERT INTO "Products" ("Id", "Name", "Slug", "Status", "ShortDescription", "Description", "IsFeatured", "CreatedAt", "UpdatedAt") VALUES
        ('${product}', 'Cart test product', '${product}', 'published', '', '', false, now(), now()),
        ('${draft}', 'Cart test draft', '${draft}', 'draft', '', '', false, now(), now());
      INSERT INTO "ProductVariants" ("Id", "ProductId", "Sku", "PriceCents", "StockQuantity", "IsActive", "IsDefault") VALUES
        ('${first}', '${product}', '${first}', 199, 12, true, true),
        ('${second}', '${product}', '${second}', 349, 5, true, false),
        ('${inactive}', '${product}', '${inactive}', 499, 9, false, false),
        ('${soldOut}', '${product}', '${soldOut}', 649, 0, true, false),
        ('${hidden}', '${draft}', '${hidden}', 599, 9, true, true);
      COMMIT;`);

    async function login(client, address) {
      await client.request('auth/login', 200, { data: { email: address, password }, token: await client.csrf() });
    }

    const guest = new Client(origin);
    await guest.request('cart', 401);
    await guest.request('cart/items', 401, { data: { variantId: first, quantity: 1 } });
    const admin = new Client(origin);
    await admin.request('auth/login', 200, { data: { email: email('admin'), password: 'Auth-regression-Initial-42!' }, token: await admin.csrf() });
    await admin.request('cart', 403);

    const [a, b] = addresses.map(() => new Client(origin));
    for (const [index, client] of [a, b].entries()) {
      const address = addresses[index];
      const token = await client.csrf();
      await client.request('auth/register', 202, { data: { email: address, password }, token });
      const confirmation = await readToken(mailDir, address, 'Bestätigungs-Token');
      await client.request('auth/confirm-email', 200, { data: { email: address, token: confirmation }, token });
      await login(client, address);
    }

    const cart = async client => (await client.request('cart', 200)).body;
    const initialA = await cart(a);
    const initialB = await cart(b);
    assert.deepEqual(initialA.items, []);
    assert.deepEqual(initialB.items, []);
    assert.notEqual(initialA.customerId, initialB.customerId);
    const token = initialA.csrfToken;
    assert.ok(token);
    const add = async (client, csrfToken, variantId, quantity, status = 200, extra = {}) =>
      (await client.request('cart/items', status, { data: { ...extra, variantId, quantity }, token: csrfToken })).body;
    const patch = (quantity, expectedQuantity, status = 200) => a.request(`cart/items/${first}`, status, {
      method: 'PATCH', token, data: { quantity, expectedQuantity },
    });
    await add(a, undefined, first, 1, 400);
    await add(b, token, first, 1, 400);
    for (const quantity of [-1, 0, 1.5]) await add(a, token, first, quantity, 400);
    await add(a, token, ' ', 1, 400);
    await add(a, token, missing, 1, 404);
    for (const id of [inactive, hidden, soldOut]) await add(a, token, id, 1, 409);
    await add(a, token, first, 13, 409);

    const exact = await add(a, token, first, 2, 200, { customerId: initialB.customerId, priceCents: 1 });
    assert.equal(exact.customerId, initialA.customerId);
    assert.equal(exact.items[0].priceCents, 199);
    assert.equal(exact.subtotalCents, 398);
    assert.equal((await add(a, token, first, 1)).items.length, 1);
    assert.equal((await patch(4, 3)).body.items[0].quantity, 4);
    await patch(2, 3, 409);
    await b.request(`cart/items/${first}`, 404, { method: 'PATCH', token: initialB.csrfToken, data: { quantity: 1, expectedQuantity: 4 } });
    assert.deepEqual((await cart(b)).items, []);
    assert.equal((await cart(a)).quantity, 4);
    console.log('PASS: cart authorization and isolation, CSRF, input and stock validation, authoritative pricing and optimistic quantity updates');

    const merge = (client, csrfToken, data, status = 200) => client.request('cart/merge', status, { token: csrfToken, data });
    assert.equal((await add(a, token, first, 1)).quantity, 5);
    sql(`UPDATE "ProductVariants" SET "PriceCents" = 225, "StockQuantity" = 3 WHERE "Id" = '${first}';`);
    const reduced = await cart(a);
    assert.equal(reduced.items[0].priceCents, 225);
    assert.equal(reduced.items[0].availability, 'quantity-reduced');
    assert.equal(reduced.items[0].subtotalCents, null);
    const overStockMerge = { mergeId: randomUUID(), items: [{ variantId: first, quantity: 1 }] };
    for (let attempt = 0; attempt < 2; attempt++) {
      const { body } = await merge(a, token, overStockMerge);
      assert.deepEqual(body.adjustments, [{ variantId: first, requestedQuantity: 1, addedQuantity: 0, reason: 'limited' }]);
      assert.equal(lines(body).get(first).quantity, 5);
      assert.equal(lines(body).get(first).availability, 'quantity-reduced');
      assert.equal(body.subtotalCents, 0);
    }
    assert.equal((await cart(a)).quantity, 5);
    assert.equal((await patch(3, 5)).body.subtotalCents, 675);
    sql(`UPDATE "ProductVariants" SET "StockQuantity" = 12 WHERE "Id" = '${first}';`);

    const mergeId = randomUUID();
    const items = [{ variantId: first, quantity: 20 }, { variantId: second, quantity: 2 },
      ...[inactive, soldOut, hidden, missing].map(variantId => ({ variantId, quantity: 1 }))];
    const deliveries = await Promise.all([merge(a, token, { mergeId, items }), merge(a, token, { mergeId, items: [...items].reverse() })]);
    for (const { body } of deliveries) {
      assert.equal(lines(body).get(first).quantity, 12);
      assert.equal(lines(body).get(second).quantity, 2);
      assert.equal(body.subtotalCents, 3398);
      assert.deepEqual(body.adjustments.find(item => item.variantId === first), {
        variantId: first, requestedQuantity: 20, addedQuantity: 9, reason: 'limited',
      });
      assert.equal(body.adjustments.filter(item => item.reason === 'unavailable').length, 4);
    }
    await merge(a, token, { mergeId, items: [{ variantId: first, quantity: 1 }] }, 409);
    sql(`UPDATE "ProductVariants" SET "StockQuantity" = 0 WHERE "Id" = '${second}';`);
    assert.equal(lines(await cart(a)).get(second).availability, 'out-of-stock');
    assert.equal((await a.request(`cart/items/${second}`, 200, { token, method: 'DELETE' })).body.items.length, 1);
    assert.deepEqual((await a.request('cart', 200, { token, method: 'DELETE' })).body.items, []);
    assert.deepEqual((await merge(a, token, { mergeId, items })).body.items, []);

    await Promise.all(Array.from({ length: 6 }, () => add(b, initialB.csrfToken, first, 1)));
    const concurrent = await cart(b);
    assert.equal(concurrent.items.length, 1);
    assert.equal(concurrent.quantity, 6);
    const otherMerge = await merge(b, initialB.csrfToken, { mergeId, items: [{ variantId: first, quantity: 1 }] });
    assert.equal(otherMerge.body.quantity, 7);
    assert.deepEqual((await cart(a)).items, []);

    await b.request('auth/logout', 204, { token: await b.csrf(), method: 'POST' });
    await b.request('cart', 401);
    await server.stop();
    await server.start();
    await login(b, addresses[1]);
    assert.equal((await cart(b)).quantity, 7);
    console.log('PASS: price and stock changes, removal and clear, guest merge and retry, concurrent first writes and persistence after restart and sign-in');
  } finally {
    // Remove only this run's cart references before deleting its temporary catalogue fixtures.
    sql(`BEGIN;
      DELETE FROM "ShoppingCarts" WHERE "CustomerId" IN (SELECT "Id" FROM "AspNetUsers" WHERE "Email" IN ('${addresses[0]}', '${addresses[1]}'));
      DELETE FROM "Products" WHERE "Id" IN ('${product}', '${draft}');
      COMMIT;`);
  }
}
