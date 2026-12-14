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
 assert.equal((battlefieldStatusMarkup(p).match(/battlefield-tint-(ward|bane|drain)/g)||[]).length,3);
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
test("art tint uses a single 20 percent opacity layer and does not intercept clicks",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("./public/style.css",import.meta.url),"utf8");
 const rule=css.match(/\.tile \.battlefield-tint\{([^}]+)\}/)?.[1]||"";
 assert.match(rule,/opacity:\.2/);
 assert.match(rule,/pointer-events:none/);
 assert.match(rule,/inset:25% 13% 19%/);
});
