import {test} from "node:test";
import assert from "node:assert/strict";
import {layeredCardPlan,indexedArtwork,renderLayeredFace} from "./public/core.js";

test("layered live values and alternate form fallback",()=>{
 const card=["测试",5,4,5],id=10824110;
 const h=layeredCardPlan(id,card,{costModifier:-2,atkMod:2},"hand");
 assert.deepEqual([h.shape,h.cost,h.attack,h.hp,h.costTone,h.atkTone],["hand",3,6,5,"stat-up","stat-up"]);
 const b=layeredCardPlan(id,card,{type:"follower",attack:6,maxDefense:7,damage:5,isEvolved:true},"board",true);
 assert.deepEqual([b.shape,b.cost,b.attack,b.hp,b.hpTone],["follower",null,6,2,"stat-damaged"]);
 const a=layeredCardPlan(10001210,["护符",1,0,0],{type:"amulet",countdown:2,stackCount:3},"enemy");
 assert.deepEqual([a.shape,a.countdown,a.stack,a.attack],["amulet",2,3,null]);
 assert.equal(layeredCardPlan(id,card,{card:{form:"amulet"}},"hand"),null);
 assert.equal(layeredCardPlan(id,card,{type:"follower",attack:1},"board"),null);
 const html=renderLayeredFace(b);
 assert.equal((html.match(/attack-stat/g)||[]).length,1);
 assert.equal((html.match(/defense-stat/g)||[]).length,1);
 assert.ok(!html.includes("cost-stat"));assert.ok(!html.includes("https://"));
 assert.ok(renderLayeredFace({...h,name:'<img src=x>'}).includes("&lt;img"));
});
test("source is permission gated and variants are exact",()=>{
 const id=10001120,base="https://sva.hypd.asia/data/textures/100011200.png",evo="https://sva.hypd.asia/data/textures/100011201.png",index={cards:{[id]:{base_card_id:id,textures:{base:{url:base},evo:{url:evo},skin1:{url:"https://sva.hypd.asia/data/textures/100011202.png"}}}}};
 const approved={enabled:true,permissionNote:"test"};
 assert.equal(indexedArtwork(index,id),null);
 assert.equal(indexedArtwork(index,id,false,"base",{enabled:true}),null);
 assert.equal(indexedArtwork(index,id,false,"base",approved),base);
 assert.equal(indexedArtwork(index,id,true,"base",approved),evo);
 assert.equal(indexedArtwork(index,id,true,"skin1",approved),null);
 assert.equal(indexedArtwork(index,id,false,"skin2",approved),null);
 index.cards[id].textures.base.url="https://example.com/x.png";
 assert.equal(indexedArtwork(index,id,false,"base",approved),null);
});
