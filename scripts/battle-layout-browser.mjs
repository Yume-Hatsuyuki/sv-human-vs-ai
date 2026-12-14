import { chromium } from "playwright";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const cards={10751110:["测试随从",2,2,1,""],10752110:["测试随从2",4,4,5,""]};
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
 await mkdir("qa-artifacts",{recursive:true});
 for(const [width,height] of [[1920,1080],[1600,900],[1280,720],[2560,1080],[390,844]]){
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:"block"});
  await page.route("**/*",r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());
  await Promise.all([page.waitForResponse(r=>r.url().includes("/cards.json")),page.goto(origin)]);
  await page.locator('[data-id="demo"]').click();
  await page.locator(".battle-info-lane").waitFor();
  const measure=()=>page.evaluate(()=>{
   const box=s=>{const el=document.querySelector(s),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
   return {field:box(".reference-field"),lane:box(".battle-info-lane"),inspector:box(".inspector"),enemy:box(".enemy-field-half .slot-grid"),own:box(".own-field-half .slot-grid"),history:box("#opponent-turn-log"),dock:box("#battle-cue-dock"),position:getComputedStyle(document.querySelector(".battle-info-lane")).position};
  });
  const verify=b=>{
   const inside=(a,p)=>a.x>=p.x-1&&a.y>=p.y-1&&a.right<=p.right+1&&a.bottom<=p.bottom+1;
   assert.equal(b.position,"static");
   assert.ok(inside(b.lane,b.field),"lane inside battlefield "+JSON.stringify(b));
   assert.ok(b.lane.x>=b.inspector.right-1,"lane does not overlap inspector");
   assert.ok(b.lane.right<=b.enemy.x+1&&b.lane.right<=b.own.x+1,"lane does not overlap slots");
   assert.ok(inside(b.enemy,b.field)&&inside(b.own,b.field),"both slot rows inside battlefield");
   assert.ok(Math.abs(b.enemy.x-b.own.x)<1&&Math.abs(b.enemy.right-b.own.right)<1,"slot rows aligned");
   assert.ok(b.enemy.bottom<=b.own.y+1,"rows do not overlap");
   assert.ok(inside(b.history,b.lane)&&inside(b.dock,b.lane),"information contained");
  };
  verify(await measure());
  await page.evaluate(()=>{
   document.querySelector("#opponent-turn-log").innerHTML=Array.from({length:30},(_,i)=>'<div class="opponent-turn-row">行动 '+i+' · 测试长卡牌名称</div>').join("");
   document.querySelector("#battle-cue-dock").innerHTML='<div class="battle-action-cue"><div><small>对手 · 使用卡牌</small><strong>非常非常非常长的临时行动描述</strong></div></div>';
  });
  verify(await measure());
  await page.screenshot({path:"qa-artifacts/layout-"+width+"x"+height+".png"});
  console.log(width+"x"+height,JSON.stringify(await measure()));
  await page.close();
 }
}finally{await browser.close();server.close();}
