import { chromium } from "playwright";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const hash="6a62a510ae2f4d45a956b01d49df5856";
const cards={10751110:["测试随从",2,2,1,"",hash],10752110:["测试随从2",4,4,5,"",hash]};
const gameId="12345678-abcd-4321-abcd-123456789abc";
const player={board:[],turnCount:2,life:20,pp:2,maxPp:2,ep:2,sep:2,handCount:0,deckCount:30,graveyardCount:0,crests:[]};
const frame=seq=>({seq,phase:"playing",turnCount:4,first:{...player,board:[{cardId:10751110,type:"follower",index:0,attack:2,defense:2,keywords:"ドレイン"}]},second:{...player,board:[{cardId:10752110,type:"follower",index:0,attack:4,defense:4,keywords:"守護 必殺 ドレイン"}]},firstHand:[],secondHand:[]});
const logs=[{seq:1,seat:1,description:"後攻がターン終了"},...Array.from({length:30},(_,i)=>({seq:i+2,seat:0,description:"测试随从をプレイ",cardId:10751110})),{seq:32,seat:0,description:"先攻がターン終了"}];
const replay={gameId,status:"finished",handsRevealed:true,firstAgentName:"测试对手",secondAgentName:"测试我方",winnerSeat:1,logs,replayFrames:[frame(32),frame(33)]};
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
 for(const [width,height] of [[1920,1080],[1600,900],[1280,720],[2560,1080],[390,844],[320,568],[360,640],[412,915]]){
  const portrait=width<=900&&height>width;
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:"block",hasTouch:portrait,isMobile:portrait});
  await page.route("**/*",r=>{
   const url=r.request().url();
   if(url.startsWith(origin+"/"))return r.continue();
   const headers={"access-control-allow-origin":"*"};
   if(url.endsWith("/api/games?status=finished"))return r.fulfill({json:[{gameId,status:"finished",actionCount:32,turnCount:4,firstAgentName:"测试对手",secondAgentName:"测试我方"}],headers});
   if(url.endsWith("/api/games/"+gameId+"/spectate"))return r.fulfill({json:replay,headers});
   if(url.endsWith("/"+hash+".png"))return r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH1sAAAAASUVORK5CYII=","base64")});
   return r.abort();
  });
  await Promise.all([page.waitForResponse(r=>r.url().includes("/cards.json")),page.goto(origin)]);
  // Import a local draft, then verify settings and preview are visible side by side.
  await page.locator('[data-id="deck"]').click();
  const deckDialog=page.locator("dialog.deck-dialog");
  await deckDialog.waitFor();
  const ids=Array.from({length:40},(_,i)=>10751110+Math.floor(i/3)*10);
  await page.locator("#hash").fill(ids.join(","));
  await page.locator('[data-id="decode"]').click();
  await page.locator(".deck-preview-grid .tile").first().waitFor();
  assert.equal(await page.locator(".deck-preview-grid .tile").count(),14);
  assert.equal(await page.locator(".deck-preview-heading strong").textContent(),"40 / 40");
  const deckBounds=await page.evaluate(()=>{
   const box=s=>{const el=document.querySelector(s),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}};
   return {dialog:box("dialog"),config:box(".deck-config-pane"),preview:box(".deck-preview-pane"),register:!!document.querySelector(".deck-config-pane #deckname"),registerButton:box(".deck-register [data-id='register']"),columns:getComputedStyle(document.querySelector(".deck-preview-grid")).gridTemplateColumns.split(" ").length};
  });
  assert.ok(deckBounds.register,"registration remains on configuration side");
  assert.ok(deckBounds.dialog.x>=0&&deckBounds.dialog.right<=width+1,"deck dialog fits viewport");
  if(width>760){
   assert.ok(deckBounds.config.right<=deckBounds.preview.x+1,"configuration and preview do not overlap");
   assert.ok(Math.abs(deckBounds.config.y-deckBounds.preview.y)<2,"desktop panes share top alignment");
   assert.ok(deckBounds.preview.scrollWidth<=deckBounds.preview.clientWidth+2,"preview does not scroll horizontally");
   assert.equal(deckBounds.columns,5,"exactly five desktop card columns");
   assert.ok(deckBounds.registerButton.bottom<=deckBounds.config.bottom+1&&deckBounds.registerButton.y>=deckBounds.config.y,"register button always visible");
   await page.locator(".deck-config-scroll").evaluate(el=>{const filler=document.createElement("div");filler.style.height="1600px";el.append(filler);el.scrollTop=el.scrollHeight;});
   const after=await page.locator(".deck-register [data-id=register]").boundingBox();
   assert.ok(Math.abs(after.y-deckBounds.registerButton.y)<2,"register stays fixed while configuration scrolls");
   await page.locator(".deck-config-scroll").evaluate(el=>{el.lastElementChild.remove();el.scrollTop=0;});
  }else {assert.ok(deckBounds.config.bottom<=deckBounds.preview.y+1,"mobile preview follows configuration");assert.equal(deckBounds.columns,3);}
  await page.screenshot({path:"qa-artifacts/deck-layout-"+width+"x"+height+".png"});
  await deckDialog.locator('[data-id="close"]').click();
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
   if(width<=900&&height>width){
    assert.ok(b.lane.bottom<=b.enemy.y+1,"portrait lane above both rows");
    assert.ok(b.inspector.y>=b.field.bottom-1,"portrait inspector below field");
    assert.ok(b.enemy.w>=width*.9&&b.own.w>=width*.9,"portrait slots use screen width");
   }else{
    assert.ok(b.lane.x>=b.inspector.right-1,"lane does not overlap inspector");
    assert.ok(b.lane.right<=b.enemy.x+1&&b.lane.right<=b.own.x+1,"lane does not overlap slots");
   }
   assert.ok(inside(b.enemy,b.field)&&inside(b.own,b.field),"both slot rows inside battlefield");
   assert.ok(Math.abs(b.enemy.x-b.own.x)<1&&Math.abs(b.enemy.right-b.own.right)<1,"slot rows aligned");
   assert.ok(b.enemy.bottom<=b.own.y+1,"rows do not overlap");
   assert.ok(inside(b.history,b.lane)&&inside(b.dock,b.lane),"information contained");
  };
  verify(await measure());
  if(portrait){
   const source=page.locator(".row.hand .hand-draggable").first();
   await source.waitFor();
   const a=await source.boundingBox(),z=await page.locator(".own-field-half .slot-grid").boundingBox();
   const x=a.x+a.width/2,y=a.y+a.height/2,ex=z.x+z.width/2,ey=z.y+z.height/2;
   const count=await page.locator(".row.hand .tile").count();
   const cdp=await page.context().newCDPSession(page);
   await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
   for(let i=1;i<=10;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+(ex-x)*i/10,y:y+(ey-y)*i/10}]});
   await page.locator(".hand-drag-ghost").waitFor();
   assert.equal(await page.locator(".row.board.hand-drop-active").count(),1,"touch capture survives image-to-button transfer");
   await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
   await page.waitForFunction(n=>document.querySelectorAll(".row.hand .tile").length===n,count-1);
   await cdp.detach();
   // Hand DOM can settle before the last animation unlocks input.
   await page.locator("#presentation-skip").waitFor({state:"detached"});
   await page.locator(".reference-board.presentation-locked").waitFor({state:"detached"});
   console.log(width+"x"+height+" native touch: passed");
  }
  if(portrait){
   // The current practice hand still has enough cards for the nine-card fixture.
   await page.locator('.reference-board [data-id="menu"]').click();
   await page.locator('dialog[open] [data-id="fixture-panel"]').click();
   await page.locator('dialog[open] #fixture-json').waitFor();
   const state=JSON.parse(await page.locator("#fixture-json").inputValue());
   state.gameId="portrait-fixture";state.seq=1;state.legalActions=[{actionType:"end_turn"}];
   const me=state.battle.second;
   me.hand=[...me.hand,...me.hand].slice(0,9);me.handCount=9;
   for(const p of [state.battle.first,state.battle.second])p.board=Array.from({length:5},(_,i)=>p.board[i%p.board.length]);
   await page.locator("#fixture-json").fill(JSON.stringify(state));
   await page.locator('dialog[open] [data-id="fixture-load"]').click();
   await page.locator(".row.hand .tile").nth(8).waitFor();
   const geometry=await page.evaluate(()=>{
    const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
    return {hand:box(document.querySelector(".row.hand")),cards:[...document.querySelectorAll(".row.hand .tile")].map(box),regions:[".reference-top",".enemy-control",".reference-field",".own-leader",".own-control",".turn-control",".row.hand",".inspector",".effect-panel"].map(s=>box(document.querySelector(s)))};
   });
   const inside=(a,p)=>a.x>=p.x-1&&a.y>=p.y-1&&a.right<=p.right+1&&a.bottom<=p.bottom+1;
   const viewport={x:0,y:0,right:width,bottom:height};
   assert.equal(geometry.cards.length,9);
   assert.ok(geometry.cards.every(r=>inside(r,geometry.hand)&&r.w>=38&&Math.abs(r.w/r.h-530/687)<.05),"all nine cards visible and proportional "+JSON.stringify(geometry));
   assert.ok(geometry.regions.every(r=>inside(r,viewport)),"portrait regions inside viewport");
   assert.ok(geometry.cards[5].y>geometry.cards[0].bottom-1,"nine cards wrap into two rows");
   await page.screenshot({path:"qa-artifacts/portrait-full-"+width+"x"+height+".png"});
   await page.locator('[data-id="card:hand:0"]').click();
   await page.locator('[data-id="inspect-expand"]').click();
   await page.locator("dialog[open] .detail").waitFor();
   await page.locator('dialog[open] [data-id="close"]').first().click();
  }
  await page.locator('.reference-board [data-id="menu"]').click();
  await page.locator('dialog[open] [data-id="home"]').click();
  await page.locator('main [data-id="replay-list"]').click();
  await page.locator('dialog[open] [data-id="replay-open:0"]').click();
  await page.locator("#opponent-turn-log .history-strip").first().waitFor();
  assert.equal(await page.locator("#opponent-turn-log .history-strip").count(),31);
  assert.equal(await page.locator(".row.enemy .battlefield-symbol-drain").count(),1);
  const triple=page.locator(".row.board .tile .battlefield-symbols[data-count='3']");
  assert.equal(await triple.count(),1);
  assert.equal(await triple.locator("svg").count(),3);
  assert.equal(await page.locator(".row.board .battlefield-tint").count(),1);
  assert.equal(await page.locator("#opponent-turn-log .history-art").count(),30);
  assert.equal(await page.locator("#opponent-turn-log .history-strip").first().getAttribute("data-id"),"history-card:10751110");
  assert.equal(await page.locator("#opponent-turn-log .history-art").first().getAttribute("src"),"https://shadowverse-wb.com/uploads/card_image/chs/card/"+hash+".png");
  assert.equal(await page.locator("#opponent-turn-log .history-strip").last().locator("img").count(),0);
  await page.evaluate(()=>{
   document.querySelector("#battle-cue-dock").innerHTML='<div class="battle-action-cue"><div><small>对手 · 使用卡牌</small><strong>非常非常非常长的临时行动描述</strong></div></div>';
  });
  verify(await measure());
  await page.screenshot({path:"qa-artifacts/layout-"+width+"x"+height+".png"});
  console.log(width+"x"+height,JSON.stringify(await measure()));
  await page.close();
 }
}finally{await browser.close();server.close();}
