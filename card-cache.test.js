import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("./public/card-cache-sw.js",import.meta.url),"utf8");
const origin="https://shadowverse-wb.com/uploads/card_image/chs/card/";
const scope="https://example.com/client/";

function harness({quota=false,opaque=false,brokenStorage=false}={}){
 const handlers={},items=new Map();let calls=0,puts=0;
 const response=(type="basic",ok=true)=>({type,ok,headers:{get:k=>k==="Content-Type"?"image/png":""},clone(){return response(type,ok);}});
 const cache={keys:async()=>[...items.keys()],match:async k=>items.get(k),delete:async k=>items.delete(k),put:async(k,v)=>{puts++;if(quota&&puts===1)throw Object.assign(Error("quota"),{name:"QuotaExceededError"});items.set(k,v);}};
 const self={registration:{scope},addEventListener:(k,fn)=>handlers[k]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const caches={open:async()=>{if(brokenStorage)throw Error("blocked");return cache;},delete:async()=>{items.clear();return true;}};
 const fetch=async()=>{calls++;await Promise.resolve();return response(opaque?"opaque":"basic",!opaque);};
 new Function("self","caches","fetch","Response",code)(self,caches,fetch,{error:()=>response("error",false)});
 const request=(url,patch={})=>{let result;const waits=[];handlers.fetch({request:{url,method:"GET",destination:"image",mode:"no-cors",...patch},respondWith:p=>result=p,waitUntil:p=>waits.push(p)});return {handled:!!result,done:async()=>{await result;await Promise.all(waits);await Promise.resolve();await Promise.resolve();}};};
 const message=async(type,url)=>{let answer;const waits=[];handlers.message({source:{url:scope},data:{type,url},ports:[{postMessage:x=>answer=x}],waitUntil:p=>waits.push(p)});await Promise.all(waits);return answer;};
 return {request,message,items,calls:()=>calls,puts:()=>puts};
}
test("card art cache: hits, concurrent deduplication and isolation",async()=>{
 const h=harness(),u=origin+"abc.png";
 const a=h.request(u),b=h.request(u);
 assert.equal(a.handled,true);
 await Promise.all([a.done(),b.done()]);assert.equal(h.calls(),1);
 await h.request(u).done();assert.equal(h.calls(),1);
 for(const [url,patch] of [[u,{method:"POST"}],[u,{destination:""}],[u,{mode:"cors"}],[u+"?x=1",{}],["https://api.sv-ai-arena.dev/api/games/1/state",{}],["https://shadowverse-wb.com/assets/videos/pc/top/kv_bg_movie.mp4",{}],["https://example.com/client/app.js",{}],["https://evil.example/uploads/card_image/chs/card/abc.png",{}]])assert.equal(h.request(url,patch).handled,false);
 assert.equal((await h.message("card-art-stats")).count,1);
 assert.equal((await h.message("card-art-clear")).count,0);
 await h.request(u).done();assert.equal(h.calls(),2);
});
test("cache bounds, quota fallback and opaque image failure",async()=>{
 const h=harness({opaque:true});
 for(let i=0;i<100;i++)await h.request(origin+i+".png").done();
 assert.equal(h.items.size,96);assert.equal(h.items.has(origin+"0.png"),false);
 assert.equal(h.items.has(origin+"99.png"),true);
 await h.message("card-art-error",origin+"99.png");
 assert.equal(h.items.has(origin+"99.png"),false);
 await h.request(origin+"99.png").done();assert.equal(h.calls(),100);
 const q=harness({quota:true});await q.request(origin+"q.png").done();assert.equal(q.items.size,1);assert.equal(q.puts(),2);
 const no=harness({brokenStorage:true});await no.request(origin+"q.png").done();assert.equal(no.calls(),1);assert.equal((await no.message("card-art-stats")).ok,false);
});
