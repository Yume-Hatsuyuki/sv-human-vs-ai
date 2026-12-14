/* Cache only public official card art, never Arena or application code. */
const NAME="nova-card-art:"+encodeURIComponent(self.registration.scope)+":v1";
const LIMIT=96, COOLDOWN=30000;
const inFlight=new Map(), failed=new Map();
let writes=Promise.resolve(), generation=0;
function cardUrl(value){
 return /^https:\/\/shadowverse-wb\.com\/uploads\/card_image\/chs\/card\/[A-Za-z0-9_-]{1,160}\.png$/.test(value)?value:null;
}
function serial(task){
 const result=writes.then(task,task);
 writes=result.catch(()=>{});
 return result;
}
async function openCache(){try{return await caches.open(NAME);}catch{return null;}}
function cooling(url){
 const until=failed.get(url);
 if(until>Date.now())return true;
 if(until!=null)failed.delete(url);
 return false;
}
function markFailed(url){
 if(!cooling(url)){
   failed.set(url,Date.now()+COOLDOWN);
   if(failed.size>LIMIT*2)failed.delete(failed.keys().next().value);
 }
}
function cacheable(response){
 if(response.type==="opaque")return true;
 return response.ok&&/^image\//i.test(response.headers.get("Content-Type")||"")&&!/\b(?:no-store|private)\b/i.test(response.headers.get("Cache-Control")||"");
}
async function persist(url,response,stamp){
 if(stamp!==generation||cooling(url))return;
 const cache=await openCache();if(!cache)return;
 const keys=await cache.keys();
 for(const key of keys.slice(0,Math.max(0,keys.length-LIMIT+1)))await cache.delete(key);
 try{await cache.put(url,response.clone());}
 catch(e){
   if(e?.name!=="QuotaExceededError")return;
   const remaining=await cache.keys();
   for(const key of remaining.slice(0,16))await cache.delete(key);
   try{await cache.put(url,response.clone());}catch{/* Storage is optional. */}
 }
}
function getImage(request,url){
 if(inFlight.has(url))return inFlight.get(url);
 const stamp=generation;
 const job=(async()=>{
   if(cooling(url))return {response:Response.error(),stored:Promise.resolve()};
   const cache=await openCache();let hit;
   try{hit=await cache?.match(url);}catch{}
   if(hit)return {response:hit,stored:Promise.resolve()};
   try{
     const response=await fetch(request,{credentials:"omit"});
     if(response.type!=="opaque"&&!response.ok)markFailed(url);
     const stored=cacheable(response)?serial(()=>persist(url,response,stamp)).catch(()=>{}):Promise.resolve();
     return {response,stored};
   }catch{
     markFailed(url);
     return {response:Response.error(),stored:Promise.resolve()};
   }
 })();
 inFlight.set(url,job);
 void job.then(x=>x.stored).catch(()=>{}).finally(()=>{if(inFlight.get(url)===job)inFlight.delete(url);});
 return job;
}
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const req=event.request,url=cardUrl(req.url);
 if(!url||req.method!=="GET"||req.destination!=="image"||req.mode!=="no-cors")return;
 const job=getImage(req,url);
 event.respondWith(job.then(x=>x.response.clone()));
 event.waitUntil(job.then(x=>x.stored).catch(()=>{}));
});
self.addEventListener("message",event=>{
 if(!event.source?.url?.startsWith(self.registration.scope))return;
 const data=event.data||{},port=event.ports?.[0];
 if(data.type==="card-art-error"){
   const url=cardUrl(data.url);if(!url)return;
   markFailed(url);
   event.waitUntil(serial(async()=>{const c=await openCache();await c?.delete(url);}).catch(()=>{}));
 }else if(data.type==="card-art-stats"&&port){
   event.waitUntil(serial(async()=>{const c=await openCache();port.postMessage(c?{ok:true,count:(await c.keys()).length,limit:LIMIT}:{ok:false});}).catch(()=>port.postMessage({ok:false})));
 }else if(data.type==="card-art-clear"&&port){
   generation++;failed.clear();inFlight.clear();
   event.waitUntil(serial(async()=>{await caches.delete(NAME);port.postMessage({ok:true,count:0,limit:LIMIT});}).catch(()=>port.postMessage({ok:false})));
 }
});
