import { test } from "node:test";
import assert from "node:assert/strict";
import { battlefieldStatusPlan,battlefieldStatusMarkup,statusPresentation } from "./public/core.js";
const cat=["测试",2,2,2,"","normal","evo"];
const unit={type:"follower",card:{form:"base"}};
test("battlefield keyword tints use effective live bitsets, granted and replay keywords",()=>{
 const p=battlefieldStatusPlan({...unit,keywords:1|8,kwMod:16},cat);
 assert.deepEqual(p.masks.map(m=>m.kind),["ward","bane","drain"]);
 assert.deepEqual(p.hiddenLabels,[]);
 assert.deepEqual(battlefieldStatusPlan({...unit,keywords:"Ward, Bane, Drain"},cat,"enemy").masks,p.masks);
 const html=battlefieldStatusMarkup(p);
 assert.equal((html.match(/battlefield-tint-(ward|bane|drain)/g)||[]).length,1);
 assert.match(html,/battlefield-tint-bane/);
 for(const kind of ["ward","bane","drain"])assert.match(html,new RegExp("battlefield-symbol-"+kind));
});
test("tinted keywords remain explicitly labelled, including simultaneous combat abilities",()=>{
 for(const zone of ["board","enemy"]){
  for(const [keywords,expected] of [[4|8,["毁灭","突进"]],[4|16,["突进","虹吸"]],[1|2|4|8|16,["毁灭","守护","疾驰","突进","虹吸"]]]){
   const c={...unit,keywords},p=battlefieldStatusPlan(c,cat,zone);
   const v=statusPresentation(c,cat,zone,p.hiddenLabels);
   assert.deepEqual(v.badges.map(b=>b.label),expected);
   assert.equal(v.overflow,0);
  }
 }
});
test("native Last Words use a standalone printed heading, including evolved text",()=>{
 const base=[...cat];base[4]="【入场曲】召唤1个随从。\n【谢幕曲】抽1张牌。";
 assert.equal(battlefieldStatusPlan(unit,base).lastWord,true);
 const evo=[...cat];evo[7]="【谢幕曲】抽2张牌。";
 assert.equal(battlefieldStatusPlan({...unit,isEvolved:true},evo).lastWord,true);
 const mention=[...cat];mention[4]="【入场曲】获得【谢幕曲】。";
 assert.equal(battlefieldStatusPlan(unit,mention).lastWord,false);
});
test("granted and lost Last Words respect runtime state",()=>{
 assert.equal(battlefieldStatusPlan({...unit,grantLastWordSummonSelf:true},cat).lastWord,true);
 assert.equal(battlefieldStatusPlan({...unit,grantLastWordDmgOpp2:true,lastWordLost:true},cat).lastWord,false);
 const native=[...cat];native[4]="【谢幕曲】抽1张牌。";
 assert.equal(battlefieldStatusPlan({...unit,abilitiesLost:true},native).lastWord,false);
 assert.equal(battlefieldStatusPlan({...unit,lastWordLost:"0"},native).lastWord,true);
 assert.equal(battlefieldStatusPlan({...unit,card:{form:"amulet"}},native).lastWord,false);
});
test("hand cards and missing artwork keep original status display",()=>{
 for(const p of [battlefieldStatusPlan({...unit,keywords:1},cat,"hand"),battlefieldStatusPlan({...unit,keywords:1},[])])
  assert.equal(battlefieldStatusMarkup(p),"");
});
test("Last Words skull is independent from masks and includes an accessible label",()=>{
 const p=battlefieldStatusPlan({...unit,keywords:1,grantLastWordSummonSelf:true},cat);
 assert.match(battlefieldStatusMarkup(p),/battlefield-last-word/);
 assert.match(battlefieldStatusMarkup(p),/aria-label="谢幕曲"/);
 assert.match(battlefieldStatusMarkup(p),/battlefield-tint-ward/);
});
test("art tint uses a single 25 percent opacity layer and does not intercept clicks",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("./public/style.css",import.meta.url),"utf8");
 const rule=css.match(/\.tile \.battlefield-tint\{([^}]+)\}/)?.[1]||"";
 assert.match(rule,/opacity:\.25/);
 assert.match(rule,/pointer-events:none/);
 const art=css.match(/\.tile \.battlefield-status-art\{([^}]+)\}/)?.[1]||"";
 assert.match(art,/inset:25% 13% 19%/);
 assert.match(art,/pointer-events:none/);
 assert.match(art,/z-index:1/);
});

test("all seven effects are composed independently with one tint, no external assets, and full labels",()=>{
 const bits=1|8|16|32|128|256|512;
 const c={...unit,keywords:bits};
 for(const zone of ["board","enemy"]){
  const p=battlefieldStatusPlan(c,cat,zone),html=battlefieldStatusMarkup(p);
  assert.deepEqual(p.masks.map(m=>m.kind),["ward","bane","drain","barrier","aura","intimidate","stealth"]);
  for(const kind of ["ward","bane","drain"])assert.match(html,new RegExp("battlefield-symbol-"+kind));
  for(const kind of ["barrier","aura","intimidate"])assert.match(html,new RegExp("battlefield-shape-"+kind));
  assert.match(html,/battlefield-stealth/);
  assert.equal((html.match(/battlefield-tint-(ward|bane|drain)/g)||[]).length,1);
  assert.doesNotMatch(html,/(?:href|src|id)="|url\(/);
  const labels=statusPresentation(c,cat,zone,p.hiddenLabels);
  assert.equal(labels.badges.length,7);assert.equal(labels.overflow,0);
 }
});
test("barrier and ward remain visually different, and removed barrier does not linger",()=>{
 const both=battlefieldStatusMarkup(battlefieldStatusPlan({...unit,keywords:33},cat));
 assert.match(both,/battlefield-symbol-ward/);assert.match(both,/battlefield-shape-barrier/);
 const after=battlefieldStatusMarkup(battlefieldStatusPlan({...unit,keywords:1},cat));
 assert.match(after,/battlefield-symbol-ward/);assert.doesNotMatch(after,/battlefield-shape-barrier/);
});
test("replay aliases, granted keywords and temporary stealth are recognized",()=>{
 const p=battlefieldStatusPlan({...unit,keywords:"Aura, Intimidate",kwMod:"Barrier",tempStealth:true},cat,"enemy");
 assert.deepEqual(p.masks.map(m=>m.kind),["barrier","aura","intimidate","stealth"]);
 const amulet=battlefieldStatusPlan({...unit,type:"amulet",keywords:1|8|16|32|128|256|512},cat);
 assert.deepEqual(amulet.masks.map(m=>m.kind),["aura"]);
 assert.match(battlefieldStatusMarkup(amulet),/battlefield-shape-aura/);
});

test("observed Japanese public replay drain and combined statuses render SVG",()=>{
 const p=battlefieldStatusPlan({...unit,keywords:"ドレイン"},cat,"enemy");
 assert.match(battlefieldStatusMarkup(p),/battlefield-symbol-drain/);
 const combined=battlefieldStatusPlan({...unit,keywords:"守護 必殺 ドレイン"},cat);
 const html=battlefieldStatusMarkup(combined);
 assert.match(html,/data-count="3"/);
 for(const kind of ["ward","bane","drain"])assert.match(html,new RegExp("battlefield-symbol-"+kind));
 assert.equal((html.match(/battlefield-tint-(ward|bane|drain)/g)||[]).length,1);
});

test("explicit attack prohibition draws crossed chains on both sides, never on exhausted or targetless cards",()=>{
 for(const zone of ["board","enemy"]){
  for(const flags of [{cantAttack:true},{keywords:8192},{kwMod:"CannotAttack"},{keywords:"守護 攻撃不能"}]){
   const p=battlefieldStatusPlan({...unit,...flags},cat,zone),html=battlefieldStatusMarkup(p);
   assert.match(html,/battlefield-shape-attack-sealed/);
   assert.match(html,/rotate\(40 50 50\)/);
   assert.match(html,/rotate\(-40 50 50\)/);
   assert.ok(statusPresentation({...unit,...flags},cat,zone).badges.some(b=>b.label==="无法攻击"));
  }
 }
 for(const flags of [{cantAttack:false},{cantAttack:"false"},{cantAttack:"0"},{attacksThisTurn:1,used:true},{playedThisTurn:true,attack:0}]){
  assert.doesNotMatch(battlefieldStatusMarkup(battlefieldStatusPlan({...unit,...flags},cat)),/attack-sealed/);
 }
 assert.equal(battlefieldStatusMarkup(battlefieldStatusPlan({...unit,cantAttack:true},cat,"hand")),"");
});
test("audited intrinsic gold protection, granted immunity, and distinct ordinary Ward",()=>{
 for(const id of [10374110,10374120,10654110]){
  const c={...unit,card:{cardId:id,form:"base"}};
  assert.match(battlefieldStatusMarkup(battlefieldStatusPlan(c,cat)),/battlefield-shape-destroy-proof/);
  assert.doesNotMatch(battlefieldStatusMarkup(battlefieldStatusPlan({...c,abilitiesLost:true},cat)),/destroy-proof/);
 }
 for(const id of [90031210,10031210]){
  const c={type:"amulet",card:{cardId:id,form:"base"}};
  assert.match(battlefieldStatusMarkup(battlefieldStatusPlan(c,cat)),/battlefield-shape-destroy-proof/);
 }
 assert.doesNotMatch(battlefieldStatusMarkup(battlefieldStatusPlan({...unit,card:{cardId:10273110}},cat)),/destroy-proof/);
 const combined={...unit,keywords:1|32,kwMod:32768,cantAttack:true};
 const html=battlefieldStatusMarkup(battlefieldStatusPlan(combined,cat));
 assert.match(html,/battlefield-shape-destroy-proof/);
 assert.match(html,/battlefield-symbol-ward/);
 assert.match(html,/battlefield-shape-attack-sealed/);
 assert.doesNotMatch(html,/battlefield-shape-barrier/);
 assert.ok(statusPresentation(combined,cat).badges.some(b=>b.label==="屏障"));
 assert.ok(statusPresentation(combined,cat).badges.some(b=>b.label==="免疫能力破坏"));
});
