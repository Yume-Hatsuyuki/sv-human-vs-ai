import { test } from "node:test";
import assert from "node:assert/strict";
import { matchResponse, recoverMatch, isTerminalMatchHttp } from "./public/core.js";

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
  for (const data of [undefined, null, {}])
    assert.equal(matchResponse(data).kind,"invalid");
  assert.deepEqual(matchResponse({status:"waiting"}),{kind:"recover"});
  assert.deepEqual(matchResponse({status:"waiting",gameId:null,seat:null,opponentName:null,opponentRating:null,opponentProvisional:null,pollPath:null}),{kind:"recover"});
  assert.deepEqual(matchResponse({status:"waiting",pollPath:null},path),waiting);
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

test("pathless waiting recovery resumes an already allocated game", async () => {
  let calls=0;
  const delays=[],attempts=[];
  const result=await recoverMatch({
    request:async()=>{calls++;return {gameId};},active:()=>true,
    wait:async ms=>{delays.push(ms);},onAttempt:n=>attempts.push(n)
  });
  assert.deepEqual(result,{kind:"resolved",data:{gameId}});
  assert.equal(calls,1);
  assert.deepEqual(delays,[2000]);
  assert.deepEqual(attempts,[1]);
});
test("recovery resumes normal queue polling and stops on explicit terminal state", async () => {
  for (const data of [{status:"waiting",pollPath:path},{status:"expired"}]) {
    const result=await recoverMatch({request:async()=>data,active:()=>true,wait:async()=>{}});
    assert.deepEqual(result,{kind:"resolved",data});
  }
});
test("recovery exhausts exactly three requests without inventing paths", async () => {
  let calls=0;
  const result=await recoverMatch({
    request:async()=>{calls++;return {status:"waiting",pollPath:null};},
    active:()=>true,wait:async()=>{}
  });
  assert.deepEqual(result,{kind:"failed",reason:"missing-path"});
  assert.equal(calls,3);
});
test("transient errors retry, terminal HTTP errors stop immediately", async () => {
  let calls=0;
  const result=await recoverMatch({
    request:async()=>{if(++calls===1)throw Object.assign(Error(),{httpStatus:502});return {gameId};},
    active:()=>true,wait:async()=>{}
  });
  assert.deepEqual(result,{kind:"resolved",data:{gameId}});
  assert.equal(calls,2);
  calls=0;
  const terminal=await recoverMatch({
    request:async()=>{calls++;throw Object.assign(Error(),{httpStatus:401});},
    active:()=>true,wait:async()=>{}
  });
  assert.deepEqual(terminal,{kind:"failed",reason:"terminal-http",httpStatus:401});
  assert.equal(calls,1);
});
test("stopping recovery prevents new requests and ignores late matches", async () => {
  let live=true,calls=0;
  const before=await recoverMatch({request:async()=>{calls++;return {gameId};},
    active:()=>live,wait:async()=>{live=false;}});
  assert.deepEqual(before,{kind:"stopped"});
  assert.equal(calls,0);
  live=true;
  const during=await recoverMatch({request:async()=>{calls++;live=false;return {gameId};},
    active:()=>live,wait:async()=>{}});
  assert.deepEqual(during,{kind:"stopped"});
  assert.equal(calls,1);
});
