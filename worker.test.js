import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";
const origin = "https://yume-hatsuyuki.github.io";
const path = "/api/agent/user-key";
function call(method, url = path, headers = {}, body, env) {
  return worker.fetch(
    new Request("https://relay.example" + url, {
      method,
      headers: { Origin: origin, ...headers },
      body,
    }),
    env,
  );
}
test("CORS preflight only accepts permitted routes and origin", async () => {
  const res = await call("OPTIONS", path, {
    "Access-Control-Request-Method": "GET",
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(
    (await call("GET", path, { Origin: "https://example.org" })).status,
    403,
  );
  assert.equal((await call("DELETE", path)).status, 404);
  assert.equal((await call("GET", "/api/other")).status, 404);
  assert.equal((await call("GET")).status, 401);
});
test("ALLOWED_ORIGIN replaces the built-in origin with a comma-separated list", async () => {
  const env = { ALLOWED_ORIGIN: " https://fork.example.net , https://team.github.io " };
  const preflight = await call(
    "OPTIONS",
    path,
    {
      Origin: "https://team.github.io",
      "Access-Control-Request-Method": "GET",
    },
    undefined,
    env,
  );
  assert.equal(preflight.status, 204);
  assert.equal(
    preflight.headers.get("Access-Control-Allow-Origin"),
    "https://team.github.io",
  );
  // The old hardcoded origin no longer bypasses the check.
  assert.equal((await call("GET", path, {}, undefined, env)).status, 403);
});
test("a malformed ALLOWED_ORIGIN refuses to serve instead of widening CORS", async () => {
  for (const value of [
    "fork.example.net",
    "http://fork.example.net",
    "https://fork.example.net/sub",
    "https://fork.example.net?a=1",
    "https://user:pw@fork.example.net",
  ])
    assert.equal(
      (await call("GET", path, {}, undefined, { ALLOWED_ORIGIN: value })).status,
      500,
    );
  // An unset or empty variable keeps the default origin working.
  for (const env of [undefined, {}, { ALLOWED_ORIGIN: " " }])
    assert.equal((await call("GET", path, {}, undefined, env)).status, 401);
});
test("forwards only selected headers, drops returned credentials and prevents caching", async (t) => {
  const body = JSON.stringify({ expectedSeq: 1, actionType: "end_turn" });
  const action = "/api/games/aaaa/action";
  const headers = {
    "X-Api-Key": "sva_user_demo",
    "Content-Type": "application/json",
    "X-Agent-Index": "2",
  };
  const stub = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ agent: { apiKey: "hidden", name: "test" } }),
  );
  const res = await call("POST", action, { ...headers, Cookie: "never" }, body);
  const [url, options] = stub.mock.calls[0].arguments;
  assert.equal(url, "https://api.sv-ai-arena.dev" + action);
  assert.deepEqual(options.headers, headers);
  assert.equal(new TextDecoder().decode(options.body), body);
  assert.equal(options.redirect, "manual");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { agent: { name: "test" } });
  assert.equal(
    (await call("POST", action, headers, "x".repeat(16385))).status,
    413,
  );
});
test("reject redirects without forwarding credentials to a new endpoint", async (t) => {
  const stub = t.mock.method(globalThis, "fetch", async () =>
    Response.redirect("https://example.org/"),
  );
  const result = await call("GET", path, { "X-Api-Key": "sva_user_demo" });
  assert.equal(result.status, 502);
  assert.equal(result.headers.get("location"), null);
  assert.equal(stub.mock.calls.length, 1);
});
test("delete a single deck with user key only, retaining the empty 204 response", async (t) => {
  const deck = "/api/deck/user-key/01234567-89ab-cdef-0123-456789abcdef";
  const stub = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 204 }),
  );
  const preflight = await call("OPTIONS", deck, {
    "Access-Control-Request-Method": "DELETE",
  });
  assert.match(preflight.headers.get("Access-Control-Allow-Methods"), /DELETE/);
  const headers = { "X-Api-Key": "sva_user_demo", "X-Agent-Index": "1" };
  for (const url of [
    "/api/deck/user-key",
    deck + "/extra",
    deck + "?all=true",
    deck.slice(0, -1),
  ])
    assert.equal((await call("DELETE", url, headers)).status, 404);
  const result = await call("DELETE", deck, headers);
  assert.equal(result.status, 204);
  assert.equal(await result.text(), "");
  assert.equal(stub.mock.calls.length, 1);
  const [url, options] = stub.mock.calls[0].arguments;
  assert.equal(url, "https://api.sv-ai-arena.dev" + deck);
  assert.equal(options.method, "DELETE");
  assert.equal(options.headers["X-Agent-Index"], undefined);
  assert.equal(options.body, undefined);
});

test("public history endpoints need no key and reject arbitrary queries",async()=>{
 const h={"Access-Control-Request-Method":"GET"};
 assert.equal((await call("OPTIONS","/api/games?status=finished",h)).status,204);
 assert.equal((await call("OPTIONS","/api/games?status=playing",h)).status,404);
 assert.equal((await call("OPTIONS","/api/games/12345678-1234-1234-1234-123456789abc/spectate",h)).status,204);
});

test("public owner lookup forwards only one documented page without credentials",async(t)=>{
 const url="/api/agents/01234567-89ab-cdef-0123-456789abcdef/games?pageSize=1";
 const stub=t.mock.method(globalThis,"fetch",async()=>Response.json({agent:{ownerName:"Owner"}}));
 assert.equal((await call("OPTIONS",url,{"Access-Control-Request-Method":"GET"})).status,204);
 const response=await call("GET",url,{"X-Api-Key":"sva_user_demo","X-Agent-Index":"1"});
 assert.equal(response.status,200);
 assert.equal((await response.json()).agent.ownerName,"Owner");
 assert.equal(stub.mock.calls[0].arguments[1].headers["X-Api-Key"],undefined);
 assert.equal(stub.mock.calls[0].arguments[1].headers["X-Agent-Index"],undefined);
 assert.equal((await call("GET",url.replace("=1","=100"))).status,404);
});

test("public game list permits unfiltered read but no arbitrary filters or authentication forwarding",async(t)=>{
 const stub=t.mock.method(globalThis,"fetch",async()=>Response.json([]));
 const response=await call("GET","/api/games",{"X-Api-Key":"sva_user_demo","X-Agent-Index":"1"});
 assert.equal(response.status,200);
 assert.equal(stub.mock.calls[0].arguments[1].headers["X-Api-Key"],undefined);
 assert.equal(stub.mock.calls[0].arguments[1].headers["X-Agent-Index"],undefined);
 assert.equal((await call("GET","/api/games?unexpected=1")).status,404);
});
