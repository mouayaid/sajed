import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSiteOrigin } from "../src/config/site-origin";

const accepted = [
  ["unset", undefined, undefined],
  ["empty", "", undefined],
  ["HTTPS", "https://shop.example", "https://shop.example"],
  ["HTTP localhost with port", "http://localhost:4300", "http://localhost:4300"],
  ["IPv6 localhost with port", "http://[::1]:4300", "http://[::1]:4300"],
  ["trailing slash", "https://shop.example/", "https://shop.example"],
] as const;

for (const [name, value, expected] of accepted) {
  test(`accepts ${name} configuration`, () => {
    assert.equal(parseSiteOrigin(value)?.origin, expected);
  });
}

const rejected = {
  "missing protocol": "shop.example",
  "missing hostname": "https:///",
  "malformed hostname": "https://shop..example",
  "unsupported protocol": "ftp://shop.example",
  "non-root path": "https://shop.example/store",
  "normalized-away path": "https://shop.example/./",
  "query string": "https://shop.example/?source=campaign",
  "empty query delimiter": "https://shop.example?",
  fragment: "https://shop.example/#catalogue",
  "empty fragment delimiter": "https://shop.example#",
  credentials: "https://user:secret@shop.example",
  "empty credentials": "https://@shop.example",
  "malformed port": "https://shop.example:70000",
  "malformed URL": "https:/shop.example",
  "whitespace-only value": " ",
};

for (const [name, value] of Object.entries(rejected)) {
  test(`rejects ${name}`, () => {
    assert.throws(() => parseSiteOrigin(value), /^Error: SAJED_SITE_URL must be an absolute HTTP\(S\) origin/);
  });
}
