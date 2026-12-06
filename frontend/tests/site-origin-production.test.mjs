import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const frontend = new URL("../", import.meta.url);
const nextCli = fileURLToPath(new URL("node_modules/next/dist/bin/next", frontend));
const buildIdFile = new URL(".next/BUILD_ID", frontend);
const configurationError = /SAJED_SITE_URL must be an absolute HTTP\(S\) origin/;
const product = "/produkte/bambus-organizer";
const category = "/kategorien/haushalt-wohnen";
const timeout = 20_000;

async function getPort() {
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close((error) => error ? reject(error) : resolve()));
  return port;
}

function runNext(args, origin) {
  const env = { ...process.env };
  if (origin === undefined) delete env.SAJED_SITE_URL;
  else env.SAJED_SITE_URL = origin;

  const child = spawn(process.execPath, [nextCli, ...args], { cwd: frontend, env, windowsHide: true });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const exited = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, output }));
  });
  return { child, exited, output: () => output };
}

async function start(origin) {
  const port = await getPort();
  return {
    ...runNext(["start", "--hostname", "127.0.0.1", "--port", String(port)], origin),
    address: `http://127.0.0.1:${port}`,
  };
}

async function request(address) {
  return fetch(address, { signal: AbortSignal.timeout(2_000) }).catch(() => null);
}

async function waitForResponse(server, pathname) {
  const deadline = Date.now() + timeout;
  do {
    const response = await request(server.address + pathname);
    if (response) return response;
    await delay(100);
  } while (Date.now() < deadline && server.child.exitCode === null);
  return null;
}

function stopAfterTest(t, server) {
  const timer = setTimeout(() => server.child.kill(), timeout);
  t.after(async () => {
    clearTimeout(timer);
    server.child.kill();
    await server.exited;
  });
}

test.before(async () => {
  await assert.doesNotReject(readFile(buildIdFile), "Run a valid production build before these tests.");
});

test("an invalid build origin fails before replacing the valid build", async (t) => {
  const buildId = await readFile(buildIdFile, "utf8");
  const build = runNext(["build"], "https://shop.example/store");
  stopAfterTest(t, build);
  const result = await build.exited;
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, configurationError);
  assert.equal(await readFile(buildIdFile, "utf8"), buildId);
});

for (const origin of ["example.com", "ftp://review.example/incorrect"]) {
  test(`a valid build rejects ${origin} at production startup before serving requests`, async (t) => {
    const server = await start(origin);
    stopAfterTest(t, server);
    const [result, productResponse, categoryResponse] = await Promise.all([
      server.exited,
      waitForResponse(server, product),
      waitForResponse(server, category),
    ]);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, configurationError);
    assert.doesNotMatch(result.output, /ERR_INVALID_URL|failed to pipe response/i);
    assert.equal(productResponse, null);
    assert.equal(categoryResponse, null);
  });
}

for (const [name, origin, canonical] of [
  ["unset", undefined, product],
  ["empty", "", product],
  ["HTTPS with a trailing slash", "https://review.example/", `https://review.example${product}`],
  ["HTTP localhost with a port", "http://localhost:4300", `http://localhost:4300${product}`],
]) {
  test(`production preserves storefront metadata with ${name} configuration`, async (t) => {
    const server = await start(origin);
    stopAfterTest(t, server);
    const productResponse = await waitForResponse(server, `${product}?tag=campaign`);
    assert.ok(productResponse, server.output());
    assert.equal(productResponse.status, 200);
    const productHtml = await productResponse.text();
    assert.match(productHtml, /<title>Bambus-Organizer \| SAJED<\/title>/);
    assert.deepEqual([...productHtml.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((entry) => entry[1]), [canonical]);

    const categoryResponse = await fetch(server.address + category);
    assert.equal(categoryResponse.status, 200);
    const categoryHtml = await categoryResponse.text();
    assert.match(categoryHtml, /<title>Haushalt &amp; Wohnen \| SAJED<\/title>/);
    assert.doesNotMatch(categoryHtml, /<link rel="canonical"/);

    assert.equal((await fetch(server.address)).status, 200);
    const missing = await fetch(`${server.address}/produkte/nicht-im-sortiment`);
    assert.equal(missing.status, 404);
    const missingHtml = await missing.text();
    assert.match(missingHtml, /<meta name="robots" content="noindex">/);
    assert.doesNotMatch(missingHtml, /<link rel="canonical"/);
  });
}
