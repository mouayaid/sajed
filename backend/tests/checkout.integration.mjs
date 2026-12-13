import assert from 'node:assert/strict';

const delivery = {
  firstName: 'Erika', lastName: 'Muster', street: 'Beispielstraße', houseNumber: '12 a',
  addressLine2: '', postalCode: '01067', city: 'Dresden', country: 'DE',
};
const details = { email: 'checkout@example.test', delivery };

export async function checkoutChecks({ Client, email, mailDir, origin, readToken, server, sql, fixtureId, password }, runBrowser) {
  const product = `checkout-product-${fixtureId}`;
  const variant = `checkout-variant-${fixtureId}`;
  const addresses = [email('checkout-a'), email('checkout-b')];
  await server.start(runBrowser ? undefined : email('admin'));

  async function login(client, address) {
    await client.request('auth/login', 200, { data: { email: address, password }, token: await client.csrf() });
  }

  const [a, b] = await Promise.all(addresses.map(async address => {
    const client = new Client(origin);
    const token = await client.csrf();
    await client.request('auth/register', 202, { data: { email: address, password }, token });
    const confirmation = await readToken(mailDir, address, 'Bestätigungs-Token');
    await client.request('auth/confirm-email', 200, { data: { email: address, token: confirmation }, token });
    await login(client, address);
    return client;
  }));

  assert.equal(sql(`SELECT count(*) FROM "Products" WHERE "Id" = '${product}' OR "Slug" = '${product}';`), '0');
  sql(`BEGIN;
    INSERT INTO "Products" ("Id", "Name", "Slug", "Status", "ShortDescription", "Description", "IsFeatured", "CreatedAt", "UpdatedAt")
      VALUES ('${product}', 'Checkout Testartikel', '${product}', 'published', '', '', false, now(), now());
    INSERT INTO "ProductVariants" ("Id", "ProductId", "Sku", "PriceCents", "StockQuantity", "IsActive", "IsDefault")
      VALUES ('${variant}', '${product}', '${variant}', 199, 6, true, true);
    COMMIT;`);
  try {
    const get = async client => (await client.request('checkout', 200)).body;
    const add = async (client, token) => client.request('cart/items', 200, { data: { variantId: variant, quantity: 2 }, token });
    const tokenA = await a.csrf();
    const tokenB = await b.csrf();
    if (runBrowser) {
      await add(b, tokenB);
      // Keep the unavailable cart line out of public catalogue regression fixtures.
      sql(`UPDATE "Products" SET "Status" = 'draft' WHERE "Id" = '${product}';`);
      await runBrowser();
      return;
    }

    const validate = async (client, token, status, data = details) =>
      (await client.request('checkout/validate', status, { data, token })).body;
    const anonymous = new Client(origin);
    await anonymous.request('checkout', 401);
    await validate(anonymous, await anonymous.csrf(), 401);
    const admin = new Client(origin);
    await login(admin, email('admin'));
    await admin.request('checkout', 403);
    await validate(admin, await admin.csrf(), 403);
    await validate(a, undefined, 400);
    await validate(a, tokenB, 400);

    const before = await get(a);
    assert.equal(before.email, addresses[0]);
    assert.equal((await a.request('auth/me', 200)).body.customerId, before.cart.customerId);
    assert.deepEqual((await validate(a, tokenA, 409)).issues, [{ code: 'empty_cart', variantId: null }]);
    const error = await validate(a, tokenA, 400, {
      email: 'falsch', delivery: { ...delivery, firstName: ' ', postalCode: '١٢٣٤٥', country: 'AT', city: 'x'.repeat(101) }, billing: {},
    });
    assert.equal(error.code, 'invalid_details');
    for (const field of ['email', 'delivery.firstName', 'delivery.postalCode', 'delivery.country', 'delivery.city', 'billing.street', 'billing.country'])
      assert.ok(error.errors[field], field);
    assert.equal(JSON.stringify(error).includes('falsch'), false);

    await add(a, tokenA);
    sql(`UPDATE "ProductVariants" SET "PriceCents" = 350 WHERE "Id" = '${variant}';`);
    const other = await get(b);
    assert.equal((await b.request('auth/me', 200)).body.customerId, other.cart.customerId);
    const valid = await validate(a, tokenA, 200, {
      ...details, billing: { ...delivery, city: 'Berlin', postalCode: '10115' },
      customerId: other.cart.customerId, priceCents: 1, subtotalCents: 1,
    });
    assert.equal(valid.cart.customerId, before.cart.customerId);
    assert.equal(valid.cart.items[0].priceCents, 350);
    assert.equal(valid.cart.subtotalCents, 700);
    assert.deepEqual(valid.issues, []);
    assert.equal(other.email, addresses[1]);
    assert.deepEqual((await validate(b, tokenB, 409, { ...details, customerId: before.cart.customerId })).cart.items, []);

    sql(`UPDATE "ProductVariants" SET "StockQuantity" = 1 WHERE "Id" = '${variant}';`);
    const reduced = await validate(a, tokenA, 409);
    assert.deepEqual(reduced.issues, [{ code: 'quantity-reduced', variantId: variant }]);
    assert.equal(reduced.cart.items[0].quantity, 2);
    sql(`UPDATE "Products" SET "Status" = 'draft' WHERE "Id" = '${product}';`);
    assert.deepEqual((await validate(a, tokenA, 409)).issues, [{ code: 'unavailable', variantId: variant }]);
    sql(`UPDATE "Products" SET "Status" = 'published' WHERE "Id" = '${product}';
      UPDATE "ProductVariants" SET "IsActive" = false WHERE "Id" = '${variant}';`);
    assert.deepEqual((await validate(a, tokenA, 409)).issues, [{ code: 'unavailable', variantId: variant }]);
    assert.equal((await get(a)).cart.items[0].quantity, 2);
    assert.equal(sql(`SELECT "StockQuantity" FROM "ProductVariants" WHERE "Id" = '${variant}';`), '1');
    console.log('PASS: checkout authorization, CSRF, address validation, customer isolation, live prices and availability, and unchanged cart quantities');
  } finally {
    sql(`BEGIN;
      DELETE FROM "ShoppingCartItems" WHERE "VariantId" = '${variant}' AND "CustomerId" IN
        (SELECT "Id" FROM "AspNetUsers" WHERE "Email" IN ('${addresses[0]}', '${addresses[1]}'));
      DELETE FROM "Products" WHERE "Id" = '${product}';
      COMMIT;`);
  }
}
