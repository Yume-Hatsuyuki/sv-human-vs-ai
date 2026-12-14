import { test } from "node:test";
import assert from "node:assert/strict";
import { matchResponse, isTerminalMatchHttp } from "./public/core.js";

const path = "matchmaking/queue-123";
const waiting = {kind:"waiting",path};
const gameId = "12345678-abcd-4321-abcd-123456789abc";

test("first join normalizes supported poll paths", () => {
  for (const pollPath of [path, "/"+path, "api/"+path, "/api/"+path])
    assert.deepEqual(matchResponse({pollPath}), waiting);
});
test("missing path on repeated polls preserves previous queue", () => {
  for (const data of [{status:"waiting"}, {}, {pollPath:null}, {pollPath:""}, undefined, null])
    assert.deepEqual(matchResponse(data,path), waiting);
});
test("poll rotates credentials only for a valid explicit path", () => {
  assert.deepEqual(matchResponse({pollPath:"/api/matchmaking/new_456"},path),
    {kind:"waiting",path:"matchmaking/new_456"});
});
test("immediate or delayed matches use returned game ID", () => {
  assert.deepEqual(matchResponse({gameId}),{kind:"matched",gameId});
  assert.deepEqual(matchResponse({gameId,pollPath:path},path),{kind:"matched",gameId});
});
test("first join cannot invent a missing path", () => {
  for (const data of [undefined, null, {}, {status:"waiting"}])
    assert.equal(matchResponse(data).kind,"invalid");
});
test("unsafe or malformed supplied paths are rejected, even during polling", () => {
  for (const pollPath of ["https://example.com/api/"+path,path+"?x=1",path+"/../x","games/x/state","//"+path,123])
    assert.equal(matchResponse({pollPath},path).kind,"invalid");
  assert.equal(matchResponse({}, "https://example.com/"+path).kind,"invalid");
  assert.equal(matchResponse({gameId:"../bad"},path).kind,"invalid");
  assert.equal(matchResponse([],path).kind,"invalid");
});
test("explicit terminal status does not keep polling", () => {
  for (const status of ["expired","cancelled","canceled","failed"])
    assert.deepEqual(matchResponse({status,pollPath:path},path),{kind:"ended"});
});
test("only selected terminal HTTP errors stop matching, transient failures can retry", () => {
  for (const s of [401,403,404,410]) assert.equal(isTerminalMatchHttp(s),true);
  for (const s of [undefined,400,429,500,502,503]) assert.equal(isTerminalMatchHttp(s),false);
});
