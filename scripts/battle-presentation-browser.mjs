import { chromium } from "playwright";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const gameId="12345678-abcd-4321-abcd-123456789abc";
const hash="6a62a510ae2f4d45a956b01d49df5856";
const cards={10751110:["骑士",2,2,3,"",hash],10752110:["妖精",1,2,1,"",hash],10753110:["第二随从",3,3,3,"",hash]};
const unit=(cardId,attack,maxDefense,damage=0)=>({card:{cardId},type:"follower",attack,maxDefense,damage});
const p=(board,life=20,extra={})=>({board,life,maxLife:20,pp:5,maxPp:5,ep:2,sep:2,turnCount:6,hand:[],handCount:0,deckCount:30,graveyardCount:0,publicHand:[],crests:[],destroyedFollowers:[],...extra});
const own=(life=20,damage=0)=>p([unit(10751110,2,3,damage)],life,{rally:5,initialDeck:[{cardId:11021110}]});
const enemy=(board=[],extra={})=>p(board,20,{isSecond:true,combo:board.length,initialDeck:[{cardId:11011110}],...extra});
const act={actionType:"move",moveKind:"Attack",index:0,target:0,cardId:10751110,targetCardId:10752110};
const end={actionType:"end_turn"};
const s=(seq,first,second,isYourTurn,legalActions=[])=>({gameId,seq,yourSeat:0,phase:"playing",status:"playing",isYourTurn,legalActions,battle:{first,second,totalTurns:12}});
const publicCopies=[{cardId:10752110},{cardId:10752110},{cardId:10753110}];
const initial=s(10,own(),enemy([unit(10752110,2,1)],{handCount:5,publicHand:publicCopies}),true,[act,end]);
const afterAttack=s(11,own(20,2),enemy([],{destroyedFollowers:[{cardId:10752110}],handCount:5,publicHand:publicCopies}),true,[end]);
const afterEnd=s(12,afterAttack.battle.first,afterAttack.battle.second,false);
const enemyA=unit(10752110,3,2),enemyEvolved={...enemyA,isEvolved:true,attack:5,maxDefense:4},enemyB=unit(10753110,3,3);
const final=s(16,own(17,2),enemy([enemyEvolved,enemyB],{destroyedFollowers:[{cardId:10752110}],handCount:3,publicHand:[{cardId:10752110}]}),true,[end]);
const frame=(seq,first,second)=>({seq,phase:"playing",turnCount:13,first,second,firstHand:[{cardId:99999999}],secondHand:[{cardId:88888888}]});
const info={gameId,status:"playing",logs:[
 {seq:11,seat:0,description:"骑士で妖精に攻撃",cardId:10751110,targetCardId:10752110},
 {seq:12,seat:0,description:"先攻がターン終了"},
 {seq:13,seat:1,description:"妖精をプレイ",cardId:10752110},
 {seq:14,seat:1,moveKind:"Evolve",description:"妖精が進化した",cardId:10752110},
 {seq:14,seat:1,description:"妖精でリーダーに攻撃",cardId:10752110},
 {seq:15,seat:1,description:"第二随从をプレイ",cardId:10753110},
 {seq:16,seat:1,description:"後攻がターン終了"}
],replayFrames:[
 frame(13,own(20,2),enemy([enemyA],{handCount:4,publicHand:[{cardId:10752110},{cardId:10753110}]})),
 frame(14,own(17,2),enemy([enemyEvolved],{handCount:4,publicHand:[{cardId:10752110},{cardId:10753110}]})),
 frame(15,own(17,2),enemy([enemyEvolved,enemyB],{handCount:3,publicHand:[{cardId:10752110}]}))
]};
let state=initial,actionRequests=[],polls=0;
let origin;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,"http://localhost").pathname;
  const json=x=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(x));};
  if(path==="/cards.json")return json(cards);
  if(path==="/api/agent/user-key")return json([{agentIndex:0,id:"",name:"测试",ownerName:"测试用户",deckClass:"swordcraft",rating:1500,wins:0,losses:0}]);
  if(path==="/api/deck/user-key")return json([]);
  if(path==="/api/join-game")return json({gameId,opponentName:"对手"});
  if(path==="/api/games/"+gameId+"/state"){polls++;if(state.seq===12)state=final;return json(state);}
  if(path==="/api/games/"+gameId+"/spectate"){
   if(state.seq===16)await new Promise(r=>setTimeout(r,1800));
   return json({...info,logs:info.logs.filter(x=>x.seq<=state.seq),replayFrames:info.replayFrames.filter(x=>x.seq<=state.seq)});
  }
  if(path==="/api/games/"+gameId+"/action"){
   let body="";for await(const chunk of req)body+=chunk;
   const action=JSON.parse(body);actionRequests.push(action);
   if(action.expectedSeq!==state.seq){res.statusCode=409;return json({message:"stale"});}
   if(state.seq===10&&action.moveKind==="Attack")state=afterAttack;
   else if(state.seq===11&&action.actionType==="end_turn")state=afterEnd;
   else{res.statusCode=400;return json({message:"unexpected action"});}
   return json(state);
  }
  if(path.startsWith("/api/"))return json([]);
  const file=path==="/"?"index.html":path.slice(1);
  if(!/^[\w.-]+$/.test(file)){res.statusCode=404;return res.end();}
  res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":file.endsWith(".json")?"application/json":"text/html");
  const bytes=await readFile(resolve("public",file));
  res.end(file==="index.html"?bytes.toString().replaceAll("http://127.0.0.1:37961",origin):bytes);
 }catch(e){res.statusCode=500;res.end(String(e));}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 await mkdir("qa-artifacts",{recursive:true});
 const page=await browser.newPage({viewport:{width:1600,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.addInitScript(id=>{
  localStorage.setItem("nova:key",JSON.stringify("sva_user_mock_test"));
  localStorage.setItem("nova:battle-motion",JSON.stringify(true));
  localStorage.setItem("nova:battle-setting:turn-notice",JSON.stringify(false));
  localStorage.setItem("nova:battle-setting:end-confirm",JSON.stringify(false));
  sessionStorage.setItem("nova:intro-game",id);
 },gameId);
 await page.route("**/*",r=>{
  if(r.request().url().startsWith(origin+"/"))return r.continue();
  if(r.request().url().endsWith("/"+hash+".png"))return r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH1sAAAAASUVORK5CYII=","base64")});
  return r.abort();
 });
 await page.goto(origin);
 await page.locator('[data-id="match"]').click();
 await page.locator('[data-id="join"]').click();
 const field=page.locator(".reference-field"),enemyTile=page.locator('[data-id="card:enemy:0"]'),ownTile=page.locator('[data-id="card:board:0"]');
 await enemyTile.waitFor();
 assert.equal(await page.locator('.own-leader [data-resource="rally"] b').textContent(),"5");
 assert.equal(await page.locator('.enemy-leader [data-resource="combo"] b').textContent(),"1");
 assert.equal(await page.locator('.public-hand-list [data-id="hand-info:10752110"] b').textContent(),"×2");
 assert.equal(await page.locator(".opponent-cards > span").count(),5);
 await page.evaluate(()=>{
  document.querySelector(".reference-board").__sameRoot=true;
  window.sceneTrace=[];
  const el=document.querySelector(".reference-field");
  new MutationObserver(()=>{
   window.sceneTrace.push({at:performance.now(),phase:el.dataset.presentationPhase,seq:el.dataset.presentationSeq,enemy:el.querySelectorAll(".row.enemy .tile").length,life:document.querySelector(".own-leader .life")?.textContent,evolved:!!el.querySelector(".row.enemy .tile.evo-frame")});
  }).observe(el,{attributes:true,attributeFilter:["data-presentation-phase","data-presentation-seq"]});
 });
 await ownTile.click();
 await page.locator('[data-id="aim:0"]').click();
 await enemyTile.click();
 await page.locator(".presentation-ghost").first().waitFor({state:"attached"});
 assert.equal(await enemyTile.count(),1,"defender remains before physical contact");
 const visible=await page.locator(".presentation-ghost").first().evaluate(el=>({display:getComputedStyle(el.parentElement).display,rect:el.getBoundingClientRect().width}));
 assert.notEqual(visible.display,"none","explicit game switch overrides system reduced motion");
 assert.ok(visible.rect>0);
 await page.evaluate(()=>document.querySelector('[data-id="card:enemy:0"]').click());
 assert.ok(await page.locator("#presentation-skip").count(),"stale card click cannot cancel playback");
 assert.equal(actionRequests.length,1);
 assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem("nova:turn-clock")).id)).includes('"11"'),"clock uses accepted seq before visuals finish");
 await enemyTile.waitFor({state:"detached"});
 await page.locator("#presentation-skip").waitFor({state:"detached"});
 assert.equal(await ownTile.locator(".official-stat-health").getAttribute("data-value"),"1");
 assert.equal(await page.evaluate(()=>document.querySelector(".reference-board").__sameRoot),true,"no whole-board DOM replacement");
 await page.screenshot({path:"qa-artifacts/after-collision.png"});
 await page.locator('[data-id="end"]').click();
 await page.locator('[data-id="menu"]').click();
 await page.locator('dialog [data-id="battle-settings"]').click();
 await page.locator('#voice-volume').waitFor();
 await page.locator('#voice-volume').evaluate(el=>{el.value="37";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("nova:turn-clock")||"null")?.id?.includes('"16"'));
 assert.equal(await page.locator('dialog[open] h2').textContent(),"对局设置","settings survive opponent sync");
 assert.equal(await page.locator('#voice-volume').inputValue(),"37");
 await page.locator('dialog [data-id="presentation-diagnostics"]').click();
 assert.equal(await page.locator('dialog[open] h2').textContent(),"演出诊断");
 assert.ok(await page.locator("#presentation-skip").count(),"settings do not skip queued animation");
 await page.locator('dialog [data-id="battle-settings"]').click();
 await page.locator('dialog [data-id="close"]').first().click();
 await page.locator('[data-id="history"]').click();
 await page.locator('dialog[data-history-view="list"]').waitFor();
 await page.locator("#history-content .history-event").first().waitFor();
 await page.waitForFunction(()=>document.querySelector(".reference-field")?.dataset.presentationSeq==="13"&&document.querySelector(".reference-field")?.dataset.presentationPhase==="settlement");
 assert.equal(await page.locator(".row.enemy .tile").count(),1);
 assert.equal(await page.locator(".own-leader .life").textContent(),"20");
 assert.equal(await page.locator('.public-hand-list [data-id="hand-info:10752110"] b').textContent(),"×1");
 assert.equal(await page.locator(".opponent-cards > span").count(),4);
 assert.equal(await page.locator('.public-hand-list [data-id="hand-info:10753110"]').count(),1);
 assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem("nova:turn-clock")).id)).includes('"16"'),"final turn clock already running before first enemy step settles");
 await page.waitForFunction(()=>document.querySelector(".own-leader .life")?.textContent==="17");
 await page.locator("#presentation-skip").waitFor({state:"detached"});
 assert.equal(await page.locator(".row.enemy .tile").count(),2);
 assert.equal(await page.locator('.enemy-leader [data-resource="combo"] b').textContent(),"2");
 const enemyPositions=await page.locator(".row.enemy .tile").evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.id,x:n.getBoundingClientRect().x})));
 assert.deepEqual(enemyPositions.map(n=>n.id),["card:enemy:1","card:enemy:0"]);
 assert.ok(enemyPositions[0].x<enemyPositions[1].x);
 assert.equal(await page.locator(".own-leader .life").textContent(),"17");
 assert.equal(await page.locator('.public-hand-list [data-id="hand-info:10753110"]').count(),0);
 assert.equal(await page.locator(".opponent-cards > span").count(),3);
 assert.equal(await page.locator('dialog[data-history-view="list"]').count(),1,"opponent updates preserve opened history");
 await page.locator("#history-content").getByText("第二随从",{exact:false}).first().waitFor();
 await page.locator('dialog [data-id="history-tab:overflow"]').click();
 assert.equal(await page.locator('dialog[data-history-view="list"]').count(),1);
 await page.locator('dialog [data-id="close"]').click();
 const trace=await page.evaluate(()=>window.sceneTrace);
 assert.ok(trace.some(x=>x.seq==="13"&&x.enemy===1&&x.life==="20"),JSON.stringify(trace));
 assert.ok(trace.some(x=>x.seq==="14"&&x.life==="17"),JSON.stringify(trace));
 const attackAt=trace.findIndex(x=>x.seq==="14"&&x.phase==="attack");
 assert.ok(attackAt>=0&&trace[attackAt].evolved&&trace[attackAt].life==="20",JSON.stringify(trace));
 assert.ok(trace.slice(0,attackAt).some(x=>x.seq==="14"&&x.phase==="evolve"),JSON.stringify(trace));
 const collision=trace.find(x=>x.seq==="14"&&x.phase==="settlement");
 const nextPlay=trace.find(x=>x.seq==="15"&&x.phase==="play");
 assert.ok(collision&&nextPlay&&nextPlay.at-collision.at>=1250,"damage number must finish before the next action: "+JSON.stringify(trace));
 assert.equal(actionRequests.length,2);assert.ok(polls>=2);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:"qa-artifacts/after-opponent-turn.png"});
 console.log("Live mock: contact before settlement, intermediate public frames, real clock, stable root and exactly two submitted actions verified.");
}finally{await browser.close();server.close();}
