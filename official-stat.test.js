import { test } from "node:test";
import assert from "node:assert/strict";
import { officialStatPlan, officialStatMarkup } from "./public/core.js";
const card=["测试",3,2,3,"","normal","evo"];
const unit={type:"follower",card:{cardId:1},attack:2,maxDefense:3,damage:0};
test("unchanged printed stats need no SVG",()=>{
 assert.deepEqual(officialStatPlan(unit,card),[]);
 assert.deepEqual(officialStatPlan({card:{cardId:1}},card,"hand"),[]);
 assert.equal(officialStatMarkup([]),"");
});
test("damage changes only the health number",()=>{
 assert.deepEqual(officialStatPlan({...unit,damage:1},card),[{kind:"health",value:2,tone:"stat-damaged",overlay:true}]);
});
test("buff and reduced cost are independent",()=>{
 const plan=officialStatPlan({card:{cardId:1},atkMod:2,costModifier:-1},card,"hand");
 assert.deepEqual(plan.map(x=>[x.kind,x.value,x.tone]),[["cost",2,"stat-up"],["attack",4,"stat-up"]]);
});
test("evolved art still compares against printed original stats",()=>{
 assert.deepEqual(officialStatPlan({...unit,isEvolved:true,attack:4,maxDefense:5},card).map(s=>[s.kind,s.value]),[["attack",4],["health",5]]);
});
test("missing or incompatible artwork retains old badges",()=>{
 const noArt=officialStatPlan(unit,["测试",3,2,3]);
 assert.equal(noArt.length,2);assert.ok(noArt.every(x=>!x.overlay));
 const transformed=officialStatPlan(unit,["法术",1,0,0,"","art"]);
 assert.equal(transformed.length,2);assert.ok(transformed.every(x=>!x.overlay));
});
test("spell with reduced cost does not get attack/health",()=>{
 assert.deepEqual(officialStatPlan({card:{cardId:1},costModifier:-1},["法术",3,0,0,"","art"],"hand").map(x=>x.kind),["cost"]);
});
test("SVG emits only changed areas with scoped gradients, multi-digit fitting",()=>{
 const s=officialStatMarkup([{kind:"attack",value:12,tone:"stat-up",overlay:true}],"board-0");
 assert.match(s,/viewBox="0 0 530 687"/);
 assert.match(s,/official-stat-board-0-attack/);
 assert.match(s,/data-value="12"/);
 assert.match(s,/lengthAdjust="spacingAndGlyphs"/);
 assert.doesNotMatch(s,/official-stat-health/);
});

test("single stat glyphs use larger fixed-width proportions and thinner strokes",()=>{
 for(const [kind,size,width,y] of [["cost",91,50,125],["attack",87,49,652],["health",87,49,650]]){
   const s=officialStatMarkup([{kind,value:4,overlay:true}],"test");
   assert.ok(s.includes('y="'+y+'" font-size="'+size+'" textLength="'+width+'"'));
   assert.match(s,/stroke-width="2\.5"/);
 }
});
test("multi-digit stats retain their previous safe fit and baseline",()=>{
 for(const [kind,width,y] of [["cost",66,118],["attack",49,644],["health",65,642]]){
   const s=officialStatMarkup([{kind,value:12,overlay:true}],"test");
   assert.ok(s.includes('y="'+y+'" font-size="65" textLength="'+width+'"'));
 }
});
