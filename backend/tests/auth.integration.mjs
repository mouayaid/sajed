import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { cartChecks } from './cart.integration.mjs';
import { checkoutChecks } from './checkout.integration.mjs';
import { orderChecks } from './orders.integration.mjs';
import { reservationChecks } from './reservations.integration.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const api = join(root, 'backend/src/Sajed.Api/bin/Debug/net10.0/Sajed.Api.dll');
const frontend = join(root, 'frontend');
const container = process.env.SAJED_AUTH_TEST_CONTAINER ?? 'sajed-task17-postgres-1';
const fixtureId = randomUUID();
const email = role => `auth-test-${fixtureId}-${role}@example.test`;
const fixtures = ['admin', 'confirmed', 'unconfirmed', 'browser', 'cart-a', 'cart-b', 'checkout-a', 'checkout-b', 'order-a', 'order-b'].map(email);
const password = 'Auth-regression-Initial-42!';
const replacement = 'Auth-regression-Replacement-57!';
const browserOnly = process.argv.includes('--chromium');
const cartOnly = process.argv.includes('--cart');
const checkoutOnly = process.argv.includes('--checkout');
const ordersOnly = process.argv.includes('--orders');
const reservationsOnly = process.argv.includes('--reservations');
const allChromium = browserOnly && process.argv.includes('--all');
const chromiumWorkers = process.env.SAJED_CHROMIUM_WORKERS ?? (allChromium ? '2' : '1');
if (browserOnly && !/^[1-8]$/.test(chromiumWorkers)) throw new Error('SAJED_CHROMIUM_WORKERS must be an integer from 1 to 8.');

function docker(args, input) {
  const result = spawnSync('docker', args, { encoding: 'utf8', input });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr.trim());
  return result.stdout.trim();
}

function sql(statement) {
  return docker(['exec', '-i', container, 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'sajed', '-d', 'sajed'], statement);
}

function snapshot(address) {
  return sql(`SELECT to_jsonb(u) || jsonb_build_object('roles', (
    SELECT jsonb_agg(r."Name" ORDER BY r."Name")
    FROM "AspNetUserRoles" ur JOIN "AspNetRoles" r ON r."Id" = ur."RoleId"
    WHERE ur."UserId" = u."Id"
  )) FROM "AspNetUsers" u WHERE u."Email" = '${address}';`);
}

function run(command, args, options) {
  const child = spawn(command, args, options);
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  return { child, done };
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

class Client {
  cookies = new Map();

  constructor(origin) { this.origin = origin; }

  async request(route, status, { data, token, headers: extraHeaders, method = data === undefined ? 'GET' : 'POST' } = {}) {
    const headers = new Headers(extraHeaders);
    headers.set('Cookie', [...this.cookies.values()].join('; '));
    if (token) headers.set('X-CSRF-TOKEN', token);
    if (data !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${this.origin}/api/${route}`, {
      method, headers, body: JSON.stringify(data), redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
    const cookies = response.headers.getSetCookie();
    for (const cookie of cookies) {
      const pair = cookie.split(';')[0];
      const name = pair.slice(0, pair.indexOf('='));
      if (pair.endsWith('=')) this.cookies.delete(name);
      else this.cookies.set(name, pair);
    }
    const body = await response.text();
    const expected = Array.isArray(status) ? status : [status];
    assert.ok(expected.includes(response.status), `${method} /api/${route}: expected ${expected.join(' or ')}, received ${response.status}`);
    if (route === 'auth/me' || route === 'checkout' || route === 'checkout/validate' || /^orders(?:\/|$)/.test(route)) {
      const cache = response.headers.get('cache-control')?.split(',').map(value => value.trim());
      assert.ok(cache?.includes('private') && cache.includes('no-store'), `${method} /api/${route} (${status}) must be private and no-store`);
    }
    const json = response.headers.get('content-type')?.includes('json');
    return { cookies, headers: response.headers, status: response.status, body: body && json ? JSON.parse(body) : body || null };
  }

  async csrf() {
    const { body } = await this.request('auth/csrf', 200);
    assert.ok(body.token);
    return body.token;
  }
}

async function readToken(mailDir, address, prefix) {
  for (const file of await readdir(mailDir)) {
    const message = JSON.parse(await readFile(join(mailDir, file), 'utf8'));
    if (message.address === address && message.body.startsWith(`${prefix}: `)) return message.body.split(': ')[1];
  }
  throw new Error(`Expected a ${prefix} message in the isolated development mailbox`);
}

async function backendChecks(server, origin, mailDir) {
  const adminEmail = email('admin');
  const confirmed = email('confirmed');
  const unconfirmed = email('unconfirmed');
  await server.start(adminEmail);

  const admin = new Client(origin);
  await admin.request('auth/login', 200, { data: { email: adminEmail, password }, token: await admin.csrf() });
  assert.deepEqual((await admin.request('auth/me', 200)).body.roles, ['Administrator']);
  await admin.request('admin/status', 200);
  const adminBefore = snapshot(adminEmail);
  assert.ok(adminBefore);

  const customer = new Client(origin);
  await customer.request('auth/me', 401);
  await customer.request('account', 401);
  await customer.request('admin/status', 401);
  const csrf = await customer.csrf();
  const credentials = { email: confirmed, password };
  await customer.request('auth/register', 400, { data: credentials });
  await customer.request('auth/register', 400, { data: credentials, token: 'invalid' });
  const registered = await customer.request('auth/register', 202, {
    data: { ...credentials, roles: ['Administrator'] }, token: csrf,
  });
  assert.ok(!('token' in registered.body));
  await customer.request('auth/register', 400, { data: { ...credentials, email: confirmed.toUpperCase() }, token: csrf });
  await customer.request('auth/register', 202, { data: { email: unconfirmed, password }, token: csrf });
  await customer.request('auth/login', 401, { data: credentials, token: csrf });
  await customer.request('auth/confirm-email', 400, { data: { email: confirmed, token: 'invalid' }, token: csrf });
  const confirmation = await readToken(mailDir, confirmed, 'Bestätigungs-Token');
  await customer.request('auth/confirm-email', 200, { data: { email: confirmed, token: confirmation }, token: csrf });
  const login = await customer.request('auth/login', 200, { data: { ...credentials, rememberMe: true }, token: csrf });
  const cookie = login.cookies.find(value => value.startsWith('sajed.auth='));
  assert.ok(cookie && /;\s*httponly/i.test(cookie) && /;\s*expires=/i.test(cookie));
  assert.deepEqual((await customer.request('auth/me', 200)).body.roles, ['Customer']);
  await customer.request('account', 200);
  await customer.request('admin/status', 403);
  await customer.request('auth/logout', 400, { method: 'POST', token: csrf });
  console.log('PASS: registration, normalized duplicates, confirmation, CSRF, sign-in and role authorization');

  for (const address of [confirmed, unconfirmed]) {
    const before = snapshot(address);
    assert.ok(before);
    await server.stop();
    await server.start(address.toUpperCase(), replacement, 'configured email belongs to an existing non-administrator account');
    assert.ok(snapshot(address) === before, 'Collision changed existing user data or roles');
  }
  await server.start(adminEmail, replacement);
  assert.ok(snapshot(adminEmail) === adminBefore, 'Repeated provisioning changed the existing administrator');
  await admin.request('admin/status', 200);
  await customer.request('auth/me', 200);
  const adminLogin = new Client(origin);
  const adminCsrf = await adminLogin.csrf();
  await adminLogin.request('auth/login', 401, { data: { email: adminEmail, password: replacement }, token: adminCsrf });
  await adminLogin.request('auth/login', 200, { data: { email: adminEmail, password }, token: adminCsrf });
  console.log('PASS: first and repeated administrator provisioning, confirmed and unconfirmed collisions, unchanged credentials and roles, sessions across restart');

  await customer.request('auth/logout', 204, { method: 'POST', token: await customer.csrf() });
  assert.ok(!customer.cookies.has('sajed.auth'));
  await customer.request('auth/me', 401);
  const recoveryCsrf = await customer.csrf();
  const forgot = address => customer.request('auth/forgot-password', 202, { data: { email: address }, token: recoveryCsrf });
  assert.deepEqual((await forgot(confirmed)).body, (await forgot(unconfirmed)).body);
  const resetToken = await readToken(mailDir, confirmed, 'Reset-Token');
  const reset = (token, status) => customer.request('auth/reset-password', status, {
    data: { email: confirmed, token, password: replacement }, token: recoveryCsrf,
  });
  await reset('invalid', 400);
  await reset(resetToken, 200);
  await reset(resetToken, 400);
  await customer.request('auth/login', 401, { data: credentials, token: recoveryCsrf });
  await customer.request('auth/login', 200, { data: { email: confirmed, password: replacement }, token: recoveryCsrf });
  console.log('PASS: logout, password recovery, invalid and reused reset tokens and old password rejection');

  const anonymous = new Client(origin);
  const variants = ['auth/register', 'AUTH/REGISTER', 'auth/register/'];
  for (let hit = 0; hit < 20; hit++) {
    await anonymous.request(variants[hit % variants.length], 400, { data: credentials });
  }
  for (const action of variants) await anonymous.request(action, 429, { data: credentials });
  await anonymous.request('auth/login', 400, { data: credentials });
  console.log('PASS: all accepted registration paths share one quota, with HTTP 429 after 20 requests and an independent login quota');
}

async function main() {
  const mappedPort = docker(['port', container, '5432/tcp']).match(/:(\d+)\r?$/m)?.[1];
  assert.ok(mappedPort, 'Expected a published PostgreSQL port on the isolated container');
  const origin = `http://127.0.0.1:${await freePort()}`;
  const contentRoot = await mkdtemp(join(tmpdir(), 'sajed-auth-test-'));
  const mailDir = join(contentRoot, 'dev-mail');
  function makeServer(address) {
    let apiRun;
    return {
    async start(adminEmail = '', adminPassword = password, expectedFailure) {
      assert.ok(!apiRun, 'Stop the running test API before starting another instance');
      const env = {
        ...process.env,
        DOTNET_ENVIRONMENT: 'Development', ASPNETCORE_ENVIRONMENT: 'Development',
        Logging__LogLevel__Default: 'Warning',
        ConnectionStrings__Catalogue: `Host=127.0.0.1;Port=${mappedPort};Database=sajed;Username=sajed;Password=${process.env.SAJED_AUTH_TEST_DB_PASSWORD ?? 'sajed_dev_only'}`,
        SAJED_ADMIN_EMAIL: adminEmail, SAJED_ADMIN_PASSWORD: adminPassword,
      };
      apiRun = run('dotnet', [api, '--urls', address, '--contentRoot', contentRoot], { env });
      let output = '';
      apiRun.child.stdout.on('data', chunk => { output += chunk; });
      apiRun.child.stderr.on('data', chunk => { output += chunk; });
      const exited = apiRun.done.then(code => ({ code }));
      for (let attempt = 0; attempt < 150; attempt++) {
        const outcome = await Promise.race([exited, delay(200)]);
        if (outcome) {
          apiRun = undefined;
          assert.ok(expectedFailure && outcome.code !== 0 && output.includes(expectedFailure), `API exited during startup (${outcome.code}):\n${output}`);
          return;
        }
        const response = await fetch(`${address}/api/auth/me`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
        if (response?.status === 401) {
          assert.ok(!expectedFailure, 'API started despite an administrator provisioning collision');
          return;
        }
      }
      throw new Error(`API did not become ready:\n${output}`);
    },
    async stop() {
      if (!apiRun) return;
      apiRun.child.kill();
      await apiRun.done;
      apiRun = undefined;
    },
    };
  }
  const server = makeServer(origin);
  const peerOrigin = reservationsOnly && !browserOnly ? `http://127.0.0.1:${await freePort()}` : null;
  const peer = peerOrigin && makeServer(peerOrigin);

  let ownsFixtures = false;
  try {
    assert.equal(sql(`SELECT count(*) FROM "AspNetUsers" WHERE "Email" IN (${fixtures.map(value => `'${value}'`).join(', ')});`), '0');
    ownsFixtures = true;
    const context = { Client, email, mailDir, origin, readToken, server, sql, fixtureId, password, peer, peerOrigin, container };
    async function runBrowser(specs) {
      const browserRun = run(process.execPath, [join(frontend, 'node_modules/@playwright/test/cli.js'), 'test',
        '--project=chromium', `--workers=${chromiumWorkers}`, '--retries=0', '--reporter=list', ...specs], {
        cwd: frontend, stdio: 'inherit', env: {
          ...process.env, E2E_PORT: process.env.E2E_PORT ?? String(await freePort()),
          SAJED_API_URL: origin, SAJED_CATALOGUE_API_URL: `${origin}/api/catalogue`,
          SAJED_AUTH_TEST_EMAIL: email('browser'), SAJED_AUTH_TEST_MAIL_DIR: mailDir,
          SAJED_CART_TEST_EMAIL: email('cart-a'), SAJED_CART_TEST_OTHER_EMAIL: email('cart-b'),
          SAJED_CHECKOUT_TEST_EMAIL: email('checkout-a'), SAJED_CHECKOUT_TEST_OTHER_EMAIL: email('checkout-b'),
          SAJED_CHECKOUT_TEST_PASSWORD: password,
          SAJED_ORDER_TEST_EMAIL: email('order-a'), SAJED_ORDER_TEST_OTHER_EMAIL: email('order-b'),
          SAJED_ORDER_TEST_PASSWORD: password,
        },
      });
      assert.equal(await browserRun.done, 0, 'Focused Chromium checks failed');
    }
    if (allChromium) {
      await checkoutChecks(context, () => orderChecks(context, () => runBrowser([]), true));
    } else if (reservationsOnly && !browserOnly) {
      await reservationChecks(context);
    } else if (reservationsOnly) {
      await orderChecks(context, () => runBrowser(['orders.spec.ts']));
    } else if (ordersOnly) {
      await orderChecks(context, browserOnly ? () => runBrowser(['orders.spec.ts']) : undefined);
    } else if (checkoutOnly) {
      await checkoutChecks(context, browserOnly ? () => runBrowser(['checkout.spec.ts']) : undefined);
    } else if (browserOnly) {
      await server.start();
      await runBrowser(cartOnly ? ['shopping.spec.ts', 'persistent-cart.spec.ts'] : ['auth.spec.ts', 'header.spec.ts', 'footer.spec.ts']);
    } else if (cartOnly) {
      await cartChecks({ Client, email, mailDir, origin, readToken, server, sql, fixtureId });
    } else {
      await backendChecks(server, origin, mailDir);
    }
  } finally {
    try {
      await peer?.stop();
      await server.stop();
      if (ownsFixtures) sql(`DELETE FROM "AspNetUsers" WHERE "Email" IN (${fixtures.map(value => `'${value}'`).join(', ')});`);
    } finally {
      await rm(contentRoot, { recursive: true, force: true });
    }
  }
}

await main();
