import { test } from "node:test";
import assert from "node:assert/strict";
import { relayOrigin } from "./relay.mjs";
const defaults = {
  RELAY_URL: "https://sv-human-vs-ai.example.workers.dev",
  REQUIRE_RELAY: "true",
};
test("repository setting overrides Workers default and requires HTTPS", () => {
  for (const value of ["https://api.example.org/", "api.example.org"])
    assert.equal(
      relayOrigin({ ...defaults, CLOUDFLARE_WORKER_URL: value }),
      "https://api.example.org",
    );
  for (const value of [
    "http://api.example.org",
    "https://evil.com/a",
    "https://x@evil.com",
    "example.org; img-src *",
    "example.org?test",
  ])
    assert.throws(() =>
      relayOrigin({ ...defaults, CLOUDFLARE_WORKER_URL: value }),
    );
});
test("absent domain uses deployed Worker or local development", () => {
  assert.equal(relayOrigin(defaults), defaults.RELAY_URL);
  assert.equal(relayOrigin({}), null);
  assert.throws(() => relayOrigin({ REQUIRE_RELAY: "true" }));
});
