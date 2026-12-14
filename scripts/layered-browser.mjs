import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const cards={10752110:["测试随从",3,4,5,""],10751110:["测试骑士",2,2,1,""],10654110:["测试史诗",4,4,4,""],10753110:["测试精英",5,5,5,""]};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/cards.json"){res.setHeader("Content-Type","application/json");return res.end(JSON.stringify(cards));}
  const file=path==="/"?"index.html":path.slice(1);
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
 const errors=[],external=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{if(route.request().url().startsWith(origin+"/"))return route.continue();external.push(route.request().url());return route.abort();});
 await Promise.all([page.waitForResponse(r=>r.url().includes("/cards.json")),page.goto(origin)]);
 await page.locator('[data-id="card-render-mode"]').click();
 await page.locator('[data-id="demo"]').click();
 await page.locator(".hand .layered-tile").first().waitFor();
 const first=page.locator('.hand [data-id="card:hand:0"]');
 assert.equal(await first.locator(".cost-stat").innerText(),"3");
 assert.equal(await first.locator(".attack-stat").innerText(),"4");
 assert.equal(await first.locator(".defense-stat").innerText(),"5");
 assert.equal(await first.locator(".attack-stat").count(),1);
 assert.equal(await page.locator(".row.board .layer-follower").count(),2);
 await mkdir("qa-artifacts",{recursive:true});
 await page.screenshot({path:"qa-artifacts/layered-preview.png"});
 const card=await first.boundingBox(),zone=await page.locator(".row.board").boundingBox();
 await page.mouse.move(card.x+card.width/2,card.y+card.height/2);
 await page.mouse.down();
 await page.mouse.move(zone.x+zone.width/2,zone.y+zone.height/2,{steps:12});
 assert.equal(await page.locator(".hand-drag-ghost.layered-tile").count(),1);
 await page.screenshot({path:"qa-artifacts/layered-drag.png"});
 await page.mouse.up();
 await page.waitForFunction(()=>document.querySelectorAll(".row.board .layer-follower").length===3);
 assert.equal(await page.locator(".hand .layered-tile").count(),6);
 assert.equal(external.filter(u=>u.includes("sva.hypd.asia")).length,0);
 assert.deepEqual(errors,[]);
 console.log("Layered browser: live stat nodes, drag, play, and no unauthorized media requests passed.");
}finally{await browser.close();server.close();}
