import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const delivery = {
  firstName: 'Erika', lastName: 'Muster', street: 'Beispielstraße', houseNumber: '12 a',
  addressLine2: '', postalCode: '01067', city: 'Dresden', country: 'DE',
};
const details = { email: 'orders@example.test', delivery };
const snapshot = value => {
  const { serverTime: _serverTime, ...reservation } = value.reservation;
  return { ...value, reservation };
};

export async function orderChecks({ Client, email, mailDir, origin, readToken, server, sql, fixtureId, password }, runBrowser, apiRunning = false) {
  const product = `order-product-${fixtureId}`;
  const variant = `order-variant-${fixtureId}`;
  const owners = ['order-a', 'order-b'].map(email);
  if (!apiRunning) await server.start(runBrowser ? undefined : email('admin'));

  async function account(address, register = true) {
    const client = new Client(origin);
    if (register) {
      const token = await client.csrf();
      await client.request('auth/register', 202, { data: { email: address, password }, token });
      const confirmation = await readToken(mailDir, address, 'Bestätigungs-Token');
      await client.request('auth/confirm-email', 200, { data: { email: address, token: confirmation }, token });
    }
    await client.request('auth/login', 200, { data: { email: address, password }, token: await client.csrf() });
    return { client, token: await client.csrf() };
  }

  const [a, b] = await Promise.all(owners.map(owner => account(owner)));
  const ownerFilter = `"CustomerId" IN (SELECT "Id" FROM "AspNetUsers" WHERE "Email" IN ('${owners.join("','")}'))`;
  const count = () => sql(`SELECT count(*) FROM "Orders" WHERE ${ownerFilter};`);
  const add = (user, variantId, quantity) => user.client.request('cart/items', 200, {
    data: { variantId, quantity }, token: user.token,
  });
  const place = (user, key, data, status, token = user.token) => user.client.request('orders', status, {
    data, token, headers: { 'idempotency-key': key },
  });
  const review = async user => {
    const result = await user.client.request('checkout/validate', 200, { data: details, token: user.token });
    assert.match(result.body.cartVersion, /^[0-9A-F]{64}$/);
    return { ...details, cartVersion: result.body.cartVersion };
  };

  try {
    if (runBrowser) {
      await add(a, 'var_0801', 2);
      await add(b, 'var_0801', 1);
      await runBrowser();
      return;
    }
    sql(`BEGIN;
      INSERT INTO "Products" ("Id", "Name", "Slug", "Status", "ShortDescription", "Description", "IsFeatured", "CreatedAt", "UpdatedAt")
        VALUES ('${product}', 'Order Testartikel', '${product}', 'published', '', '', false, now(), now());
      INSERT INTO "ProductVariants" ("Id", "ProductId", "Sku", "PriceCents", "StockQuantity", "IsActive", "IsDefault")
        VALUES ('${variant}', '${product}', '${variant}', 199, 6, true, true);
      COMMIT;`);

    const empty = { ...details, cartVersion: '0'.repeat(64) };
    const anonymous = { client: new Client(origin) };
    anonymous.token = await anonymous.client.csrf();
    await place(anonymous, randomUUID(), empty, 401);
    await anonymous.client.request('orders/SAJED-00000000000000000000', 401);
    const admin = await account(email('admin'), false);
    await place(admin, randomUUID(), empty, 403);
    await admin.client.request('orders/SAJED-00000000000000000000', 403);
    await place(a, randomUUID(), empty, 400, null);
    await place(a, randomUUID(), empty, 400, b.token);
    assert.equal((await place(a, 'invalid', empty, 400)).body.code, 'invalid_idempotency_key');
    assert.equal((await place(a, randomUUID(), { ...empty, cartVersion: 'bad' }, 400)).body.code, 'invalid_cart_version');
    assert.equal((await place(a, randomUUID(), empty, 409)).body.issues[0].code, 'empty_cart');
    const invalid = await place(a, randomUUID(), {
      ...empty, delivery: { ...delivery, country: 'AT', postalCode: '1234' }, billing: {},
    }, 400);
    assert.equal(invalid.body.code, 'invalid_details');
    for (const field of ['delivery.country', 'delivery.postalCode', 'billing.street']) assert.ok(invalid.body.errors[field]);
    console.log('PASS: order authentication, roles, CSRF, no-store, empty carts and address validation');

    await add(a, variant, 2);
    await add(b, variant, 1);
    const original = await review(a);
    assert.equal(count(), '0');
    sql(`UPDATE "ProductVariants" SET "PriceCents" = 350 WHERE "Id" = '${variant}';`);
    assert.equal((await place(a, randomUUID(), original, 409)).body.code, 'checkout_changed');
    const accepted = await review(a);
    const assertInvalidCart = async issue => {
      const error = await place(a, randomUUID(), accepted, 409);
      assert.equal(error.body.code, 'cart_invalid');
      assert.deepEqual(error.body.issues, [{ code: issue, variantId: variant }]);
    };
    sql(`UPDATE "ProductVariants" SET "StockQuantity" = 1 WHERE "Id" = '${variant}';`);
    await assertInvalidCart('quantity-reduced');
    sql(`UPDATE "ProductVariants" SET "StockQuantity" = 6, "IsActive" = false WHERE "Id" = '${variant}';`);
    await assertInvalidCart('unavailable');
    sql(`UPDATE "ProductVariants" SET "IsActive" = true WHERE "Id" = '${variant}';
      UPDATE "Products" SET "Status" = 'draft' WHERE "Id" = '${product}';`);
    await assertInvalidCart('unavailable');
    sql(`UPDATE "Products" SET "Status" = 'published' WHERE "Id" = '${product}';`);
    assert.equal(count(), '0');
    console.log('PASS: checkout does not create orders, price conflicts and live availability are enforced');

    const key = randomUUID();
    const submitted = { ...accepted, customerId: 'ignored', priceCents: 1, subtotalCents: 1 };
    const suffix = fixtureId.replaceAll('-', '');
    const failure = `order_failure_${suffix}`;
    sql(`CREATE FUNCTION "${failure}"() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'Order rollback fixture'; END; $$;
      CREATE TRIGGER "${failure}" BEFORE INSERT ON "OrderItems" FOR EACH ROW
      WHEN (NEW."Sku" = '${variant}') EXECUTE FUNCTION "${failure}"();`);
    try {
      await place(a, key, submitted, 500);
      assert.equal(count(), '0');
      assert.equal(sql(`SELECT count(*) FROM "OrderItems" WHERE "Sku" = '${variant}';`), '0');
    } finally {
      sql(`DROP TRIGGER "${failure}" ON "OrderItems"; DROP FUNCTION "${failure}"();`);
    }
    const outcomes = await Promise.all([place(a, key, submitted, [200, 201]), place(a, key, submitted, [200, 201])]);
    assert.deepEqual(outcomes.map(value => value.status).sort(), [200, 201]);
    let summary = outcomes[0].body;
    assert.deepEqual(snapshot(outcomes[1].body), snapshot(summary));
    assert.equal(count(), '1');
    assert.match(summary.orderNumber, /^SAJED-[0-9A-F]{20}$/);
    assert.equal(summary.status, 'pending_payment');
    assert.equal(summary.currency, 'EUR');
    assert.equal(summary.subtotalCents, 700);
    assert.equal(summary.contactEmail, details.email);
    assert.equal(summary.delivery.postalCode, '01067');
    assert.deepEqual(summary.billing, summary.delivery);
    assert.deepEqual(summary.items, [{ position: 1, productName: 'Order Testartikel', variantDescription: '', sku: variant,
      unitPriceCents: 350, quantity: 2, subtotalCents: 700 }]);
    assert.equal((await place(a, key, { ...accepted, email: 'changed@example.test' }, 409)).body.code, 'idempotency_conflict');
    assert.equal((await place(a, key, { ...accepted, billing: { ...delivery, city: 'Berlin' } }, 409)).body.code, 'idempotency_conflict');
    assert.deepEqual(snapshot((await place(a, key, { ...accepted, email: ` ${details.email} ` }, 200)).body), snapshot(summary));
    console.log('PASS: atomic rollback, concurrent duplicate creation and normalized idempotency conflicts');

    const active = await place(a, randomUUID(), accepted, 409);
    assert.equal(active.body.code, 'active_order');
    assert.equal(active.body.orderNumber, summary.orderNumber);
    const cancel = (user, number) => user.client.request(`orders/${number}/cancel`, 200, { token: user.token, method: 'POST' });
    summary = (await cancel(a, summary.orderNumber)).body;
    assert.equal(summary.status, 'cancelled');
    assert.equal(summary.reservation.status, 'released');
    const retryKey = randomUUID();
    const distinctBilling = { ...delivery, city: 'Berlin', postalCode: '10115' };
    const retryBody = { ...accepted, billing: distinctBilling };
    const lost = await fetch(`${origin}/api/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': a.token, 'idempotency-key': retryKey,
        cookie: [...a.client.cookies.values()].join('; ') },
      body: JSON.stringify(retryBody),
    });
    assert.equal(lost.status, 201);
    await lost.body.cancel();
    const retried = (await place(a, retryKey, retryBody, 200)).body;
    assert.equal(retried.billing.city, distinctBilling.city);
    assert.notEqual(retried.orderNumber, summary.orderNumber);
    const bSummary = (await place(b, key, await review(b), 201)).body;
    assert.notEqual(bSummary.orderNumber, summary.orderNumber);
    assert.equal(count(), '3');
    await b.client.request(`orders/${summary.orderNumber}`, 404);
    await a.client.request(`orders/${bSummary.orderNumber}`, 404);
    await a.client.request('orders/SAJED-00000000000000000000', 404);
    const bProfile = (await b.client.request('auth/me', 200)).body;
    await a.client.request(`orders/${summary.orderNumber}`, 404, { headers: { 'x-expected-customer': bProfile.customerId } });
    assert.equal((await a.client.request('cart', 200)).body.items[0].quantity, 2);
    assert.equal((await b.client.request('cart', 200)).body.items[0].quantity, 1);
    assert.equal(sql(`SELECT "StockQuantity" FROM "ProductVariants" WHERE "Id" = '${variant}';`), '6');
    console.log('PASS: lost response retry, customer-scoped keys and retrieval, cart and inventory unchanged');

    sql(`UPDATE "ProductVariants" SET "PriceCents" = 999, "Sku" = '${variant}-changed' WHERE "Id" = '${variant}';
      UPDATE "Products" SET "Name" = 'Neuer Name', "Status" = 'draft' WHERE "Id" = '${product}';`);
    assert.deepEqual(snapshot((await a.client.request(`orders/${summary.orderNumber}`, 200)).body), snapshot(summary));
    assert.deepEqual(snapshot((await place(a, key, accepted, 200)).body), snapshot(summary));
    await cancel(a, retried.orderNumber);
    await cancel(b, bSummary.orderNumber);
    sql(`BEGIN;
      DELETE FROM "ShoppingCartItems" WHERE "VariantId" = '${variant}' AND ${ownerFilter};
      DELETE FROM "Products" WHERE "Id" = '${product}';
      COMMIT;`);
    assert.deepEqual(snapshot((await a.client.request(`orders/${summary.orderNumber}`, 200)).body), snapshot(summary));
    console.log('PASS: historical snapshots and replay remain stable after catalogue changes');
  } finally {
    sql(`BEGIN;
      DELETE FROM "InventoryReservations" WHERE "OrderId" IN (SELECT "Id" FROM "Orders" WHERE ${ownerFilter});
      DELETE FROM "Orders" WHERE ${ownerFilter};
      DELETE FROM "ShoppingCartItems" WHERE "VariantId" = '${variant}' AND ${ownerFilter};
      DELETE FROM "Products" WHERE "Id" = '${product}';
      COMMIT;`);
  }
}
