import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import {deflateSync} from "node:zlib";
import { officialStatMarkup } from "../public/core.js";
const base="https://shadowverse-wb.com/uploads/card_image/chs/card/";
const normal="6a62a510ae2f4d45a956b01d49df5856",evo="1a73cef615274c9bb9daec17041f0aed",soldier="9544bd90ad764266bcb5ad834a753b80";
const images=new Map();
const live=process.env.LIVE_OFFICIAL_IMAGES==="1";
// Correct-sized synthetic PNGs make normal browser regression deterministic.
// Real image retrieval is available as an explicit manual check.
function fixturePng(r,g,b){
 const width=530,height=687,header=Buffer.alloc(13);
 header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
 const raw=Buffer.alloc((width*3+1)*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*(width*3+1)+1+x*3;raw[i]=r;raw[i+1]=g;raw[i+2]=b;}
 function chunk(name,data){
  const type=Buffer.from(name),payload=Buffer.concat([type,data]),length=Buffer.alloc(4),crc=Buffer.alloc(4);
  let c=0xffffffff;
  for(const byte of payload){c^=byte;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
  length.writeUInt32BE(data.length);crc.writeUInt32BE((c^0xffffffff)>>>0);
  return Buffer.concat([length,payload,crc]);
 }
 return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
}
for(const [i,hash] of [normal,evo,soldier].entries()){
 if(live){
  const response=await fetch(base+hash+".png",{signal:AbortSignal.timeout(25000)});
  assert.equal(response.status,200);
  images.set(base+hash+".png",Buffer.from(await response.arrayBuffer()));
 }else images.set(base+hash+".png",fixturePng(60+i*35,90,130));
}
const cards={10201110:["双刀哥布林",1,1,1,"",normal,evo],10621110:["勇烈的士兵",2,2,2,"",soldier]};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/cards.json"){res.setHeader("Content-Type","application/json");return res.end(JSON.stringify(cards));}
  const file=path==="/"? "index.html":path.slice(1);
  if(!/^[\w.-]+$/.test(file)){res.statusCode=404;return res.end();}
  res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":file.endsWith(".json")?"application/json":"text/html");
  res.end(await readFile(resolve("public",file)));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900},serviceWorkers:"block"});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{
  const url=route.request().url();
  if(url.startsWith(origin+"/"))return route.continue();
  if(images.has(url))return route.fulfill({status:200,contentType:"image/png",body:images.get(url)});
  return route.abort();
 });
 await Promise.all([page.waitForResponse(r=>r.url().includes("/cards.json")),page.goto(origin)]);
 await page.locator('[data-id="demo"]').click();
 await page.locator('[data-id="fixture-panel"]').click();
 const card=(id,atk,hp,extra={})=>({card:{cardId:id},type:"follower",attack:atk,maxDefense:hp,damage:0,...extra});
 const state={battle:{first:{board:[card(10201110,1,1)]},second:{board:[card(10201110,1,1,{keywords:1|8|16|32|128|256|512}),card(10201110,1,1,{damage:1,keywords:33}),card(10201110,3,3,{isEvolved:true,keywords:256|32768,cantAttack:true})],hand:[{card:{cardId:10621110}},{card:{cardId:10621110},costModifier:-1,atkMod:2,defMod:1},{card:{cardId:10621110},costModifier:10}]}}};
 await page.locator("#fixture-json").fill(JSON.stringify(state));
 await page.locator('[data-id="fixture-load"]').click();
 const own=page.locator('[data-id="card:board:0"]'), damaged=page.locator('[data-id="card:board:1"]'), evolved=page.locator('[data-id="card:board:2"]');
 const hand0=page.locator('[data-id="card:hand:0"]'),hand1=page.locator('[data-id="card:hand:1"]'),hand2=page.locator('[data-id="card:hand:2"]');
 await own.waitFor();
 assert.equal(await own.locator(".official-stat-overlay").count(),0);
 assert.equal(await own.locator(".battlefield-symbol").count(),3);
 assert.equal(await own.locator(".battlefield-shape").count(),3);
 assert.equal(await own.locator(".battlefield-stealth").count(),1);
 assert.equal(await own.locator(".battlefield-tint").count(),1);
 assert.equal(await own.locator(".card-effects .effect-icon").count(),7);
 assert.equal(await damaged.locator(".battlefield-shape-barrier").count(),1);
 assert.equal(await damaged.locator(".battlefield-symbol-ward").count(),1);
 assert.equal(await evolved.locator(".battlefield-shape-intimidate").count(),1);
 assert.equal(await evolved.locator(".battlefield-shape-destroy-proof").count(),1);
 assert.equal(await evolved.locator(".battlefield-shape-attack-sealed").count(),1);
 assert.equal(await evolved.locator(".effect-attack-sealed").textContent(),"无法攻击");
 assert.equal(await hand0.locator(".battlefield-status-art").count(),0);
 const fxBounds=await own.evaluate(el=>{
  const a=el.getBoundingClientRect(),fx=el.querySelector(".battlefield-status-art"),b=fx.getBoundingClientRect();
  return {inside:b.left>a.left&&b.right<a.right&&b.top>a.top&&b.bottom<a.bottom,pointer:getComputedStyle(fx).pointerEvents,z:getComputedStyle(fx).zIndex,labels:[...el.querySelectorAll(".card-effects .effect-icon")].map(n=>n.textContent)};
 });
 assert.equal(fxBounds.inside,true);assert.equal(fxBounds.pointer,"none");assert.equal(fxBounds.z,"1");
 for(const label of ["守护","毁灭","虹吸","屏障","灵气","威慑","潜行"])assert.ok(fxBounds.labels.includes(label));
 assert.equal(await hand0.locator(".official-stat-overlay").count(),0);
 assert.equal(await damaged.locator(".official-stat-health").getAttribute("data-value"),"0");
 assert.equal(await damaged.locator(".official-stat-attack").count(),0);
 assert.equal(await evolved.locator(".official-stat-attack").getAttribute("data-value"),"3");
 assert.ok((await evolved.locator("img").getAttribute("src")).includes(evo));
 assert.equal(await hand1.locator(".official-stat-cost").getAttribute("data-value"),"1");
 assert.equal(await hand1.locator(".official-stat-attack").getAttribute("data-value"),"4");
 assert.equal(await hand1.locator(".official-stat-health").getAttribute("data-value"),"3");
 assert.equal(await hand2.locator(".official-stat-cost").getAttribute("data-value"),"12");
 await page.locator(".reference-board img").evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode().catch(()=>{}))));
 const bounds=await hand1.evaluate(el=>{const a=el.querySelector("img").getBoundingClientRect(),b=el.querySelector("svg.official-stat-overlay").getBoundingClientRect();return [a.x-b.x,a.y-b.y,a.width-b.width,a.height-b.height]});
 assert.ok(bounds.every(n=>Math.abs(n)<1),"overlay matches card image bounds: "+bounds);
 await mkdir("qa-artifacts",{recursive:true});
 await page.screenshot({path:"qa-artifacts/official-stat-preview.png"});
 const src=await hand1.boundingBox(),zone=await page.locator(".row.board").boundingBox();
 await page.mouse.move(src.x+src.width/2,src.y+src.height/2);
 await page.mouse.down();
 await page.mouse.move(zone.x+zone.width/2,zone.y+zone.height/2,{steps:10});
 const ghost=page.locator(".hand-drag-ghost .official-stat-overlay");
 if(await ghost.count()){
  assert.equal(await ghost.locator(".official-stat-cost").getAttribute("data-value"),"1");
  assert.equal(await ghost.locator("linearGradient").first().getAttribute("id"),"official-stat-hand-1-cost-drag");
  await page.screenshot({path:"qa-artifacts/official-stat-drag.png"});
 }
 await page.mouse.up();
 assert.deepEqual(errors,[]);
 // Full-size comparison independent of the battle layout.
 await page.evaluate(({url,markup})=>{
  document.body.innerHTML='<div class="tile" id="sample" style="width:530px;height:687px;border-radius:0"><img src="'+url+'">'+markup+'</div>';
 },{url:base+soldier+".png",markup:officialStatMarkup([{kind:"cost",value:10,tone:"stat-down",overlay:true},{kind:"attack",value:5,tone:"stat-up",overlay:true},{kind:"health",value:1,tone:"stat-damaged",overlay:true}],"sample")});
 await page.locator("#sample img").evaluate(i=>i.decode());
 await page.locator("#sample").screenshot({path:"qa-artifacts/official-stat-fullsize.png"});
 console.log("Browser: "+(live?"real official PNGs":"synthetic 530x687 PNG fixtures")+", unchanged stats, damage, evolution, multi-digit, matching bounds and SVG rendering passed.");
}finally{await browser.close();server.close();}
