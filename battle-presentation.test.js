import {test} from "node:test";
import assert from "node:assert/strict";
import {presentationPlan,locatePresentationAction,collisionVector,evolutionPresentationState,boardSlotIndex} from "./public/battle-presentation.js";
const card=(id,attack=2,maxDefense=2)=>({type:"follower",card:{cardId:id},attack,maxDefense,damage:0});
const p=(board=[],life=20,hand=[])=>({board,life,hand});
const state=(seq,first,second)=>({gameId:"g",seq,yourSeat:0,phase:"playing",battle:{first,second}});
const cards={1:["骑士"],2:["龙娘"],3:["妖精"]};
const a=state(1,p([card(1)],20,[card(3)]),p([card(2)]));
const b=state(2,p([card(1)],20,[card(3)]),p([],20));
const c=state(4,p([card(1),card(3)],20,[]),p([],18));
test("confirmed attack locates both original cards and commits only server result",()=>{
 const steps=presentationPlan(a,b,{actionType:"move",moveKind:"Attack",index:0,target:0},null,cards);
 assert.equal(steps.length,1);assert.equal(steps[0].after,b);
 assert.deepEqual(locatePresentationAction(a,steps[0].actions[0]),{zone:"board",sourceZone:"board",sourceIndex:0,targetZone:"enemy",targetIndex:0,targetLeader:false});
});
test("real public intermediate frames are used in order and hidden hands are ignored",()=>{
 const f={seq:2,first:{board:[{cardId:1,attack:2,defense:2}],life:20},second:{board:[],life:20},firstHand:[{cardId:999}],secondHand:[{cardId:888}]};
 const logs=[{seq:3,seat:0,description:"妖精をプレイ",cardId:3},{seq:2,seat:0,description:"骑士で龙娘に攻撃",cardId:1,targetCardId:2},{seq:5,seat:0,description:"骑士をプレイ"}];
 const plan=presentationPlan(a,c,null,{logs,replayFrames:[f]},cards);
 assert.deepEqual(plan.map(x=>[x.seq,x.exact]),[[2,true],[3,false],[4,true]]);
 assert.deepEqual(plan[0].after.battle.first.hand,a.battle.first.hand);
 assert.equal(plan[0].after.battle.second.board.length,0);
 assert.equal(plan[1].after,null);assert.equal(plan.at(-1).after,c);
});
test("missing frames do not generate fictitious intermediate HP or board",()=>{
 const logs=[{seq:2,seat:1,description:"龙娘を進化",cardId:2},{seq:3,seat:1,description:"龙娘でリーダーに攻撃",cardId:2}];
 const steps=presentationPlan(a,c,null,{logs},cards);
 assert.deepEqual(steps.map(s=>[s.seq,s.exact]),[[2,false],[3,false],[4,true]]);
 assert.equal(steps[1].before,a);assert.equal(steps[1].actions[0].targetLeader,true);
});
test("duplicate confirmed log is not animated twice and same sequence is ignored",()=>{
 const action={actionType:"move",moveKind:"Attack",index:0,target:0};
 const logs=[{seq:2,seat:0,description:"骑士で龙娘に攻撃",cardId:1}];
 assert.equal(presentationPlan(a,b,action,{logs},cards)[0].actions.length,1);
 assert.deepEqual(presentationPlan(a,a,action,{logs},cards),[]);
});
test("ambiguous duplicate actors are never guessed, opponent hand stays hidden",()=>{
 const scene=state(1,p([card(1)]),p([card(2),card(2)],20,[card(3)]));
 const loc=locatePresentationAction(scene,{kind:"attack",seat:1,id:"2",sourceZone:"board",targetId:1});
 assert.equal(loc.sourceIndex,null);assert.equal(loc.targetIndex,0);
 assert.equal(locatePresentationAction(scene,{kind:"play",seat:1,id:"3",sourceZone:"hand"}).sourceZone,"hidden");
});
test("collision stops at contact edge with a small visual overlap, not target center",()=>{
 const s={left:0,top:200,width:100,height:120},t={left:0,top:0,width:100,height:120};
 const v=collisionVector(s,t);
 assert.equal(v.x,0);assert.ok(v.y<0&&v.y>-100);
 assert.deepEqual(collisionVector(s,s),{x:0,y:0});
});

test("structured opponent moves work when localized description is not recognized",()=>{
 const logs=[{seq:2,seat:1,moveKind:"AttackLeader",cardId:2,description:"action"}];
 const step=presentationPlan(a,b,null,{logs},cards)[0];
 assert.equal(step.actions[0].kind,"attack");assert.equal(step.actions[0].targetLeader,true);
});

test("explicit evolution changes visual card before attack in same sequence without guessing stats",()=>{
 const logs=[{seq:2,seat:1,moveKind:"Evolve",cardId:2,description:"action"},{seq:2,seat:1,moveKind:"Attack",cardId:2,targetCardId:1,description:"action"}];
 const plan=presentationPlan(a,b,null,{logs},cards);
 assert.deepEqual(plan[0].actions.map(x=>x.kind),["evolve","attack"]);
 const visual=evolutionPresentationState(a,plan[0].actions[0]);
 assert.notEqual(visual,a);assert.equal(visual.battle.second.board[0].isEvolved,true);
 assert.equal(visual.battle.second.board[0].attack,a.battle.second.board[0].attack);
 assert.equal(visual.battle.second.board[0].maxDefense,a.battle.second.board[0].maxDefense);
 assert.equal(visual.battle.second.life,a.battle.second.life);
 assert.equal(a.battle.second.board[0].isEvolved,undefined);
 assert.equal(locatePresentationAction(visual,plan[0].actions[1]).sourceIndex,0);
 assert.equal(plan[0].after,b);
});
test("super evolution without frame is visual only; ambiguous copies do not change",()=>{
 const action={kind:"super_evolve",seat:1,id:"2",sourceZone:"board"};
 const visual=evolutionPresentationState(a,action);
 assert.equal(visual.battle.second.board[0].isSuperEvolved,true);
 const ambiguous=state(1,p([card(1)]),p([card(2),card(2)]));
 assert.equal(evolutionPresentationState(ambiguous,action),ambiguous);
});
test("an actual attack before evolution is not arbitrarily reordered",()=>{
 const logs=[{seq:2,seat:1,moveKind:"Attack",cardId:2,targetCardId:1},{seq:3,seat:1,moveKind:"Evolve",cardId:2}];
 assert.deepEqual(presentationPlan(a,c,null,{logs},cards).flatMap(s=>s.actions.map(x=>x.kind)),["attack","evolve"]);
});

test("public hand snapshots update per action, preserve duplicate counts, and never read private hands",()=>{
 const known=[{cardId:2},{card:{cardId:2}},{cardId:3}];
 const before=state(1,p(),{...p(),handCount:5,publicHand:known});
 const after=state(4,p(),{...p(),handCount:3,publicHand:[{cardId:3}]});
 const frame=(seq,handCount,publicHand)=>({seq,first:{board:[],life:20},second:{board:[],life:20,handCount,...(publicHand===undefined?{}:{publicHand})},firstHand:[{cardId:777}],secondHand:[{cardId:888}]});
 const steps=presentationPlan(before,after,null,{replayFrames:[frame(2,4,[{cardId:2},{cardId:3}]),frame(3,3,undefined)]},cards);
 assert.deepEqual(steps[0].after.battle.second.publicHand.map(c=>c.cardId),[2,3]);
 assert.equal(steps[0].after.battle.second.handCount,4);
 assert.equal(steps[0].after.battle.second.publicHandPending,false);
 assert.deepEqual(steps[1].after.battle.second.publicHand,steps[0].after.battle.second.publicHand);
 assert.equal(steps[1].after.battle.second.publicHandPending,true);
 assert.equal(steps[1].after.battle.second.handCount,3);
 assert.deepEqual(steps[2].after.battle.second.publicHand,[{cardId:3}]);
 assert.equal(steps[2].after,after);
 assert.equal(before.battle.second.publicHand.length,3);
 assert.ok(!JSON.stringify(steps).includes("888"));
});
test("explicit empty public hand clears previous information, omitted does not",()=>{
 const before=state(1,p(),{...p(),publicHand:[{cardId:2}]});
 const after=state(3,p(),{...p(),publicHand:[]});
 const f={seq:2,first:{board:[],life:20},second:{board:[],life:20,handCount:0,publicHand:[]}};
 const step=presentationPlan(before,after,null,{replayFrames:[f]},cards)[0];
 assert.deepEqual(step.after.battle.second.publicHand,[]);
 assert.equal(step.after.battle.second.publicHandPending,false);
});

test("same sequence and identical text can be distinct actions; only stable event IDs deduplicate",()=>{
 const log={seq:2,seat:1,moveKind:"Attack",cardId:2,targetCardId:1,description:"龙娘攻击"};
 assert.equal(presentationPlan(a,b,null,{logs:[log,{...log}]},cards)[0].actions.length,2);
 assert.equal(presentationPlan(a,b,null,{logs:[{...log,eventId:"x"},{...log,eventId:"x"}]},cards)[0].actions.length,1);
 const local={seq:2,seat:0,moveKind:"Attack",cardId:1,targetCardId:2,description:"骑士攻击"};
 const action={actionType:"move",moveKind:"Attack",index:0,target:0};
 assert.equal(presentationPlan(a,b,action,{logs:[local,{...local}]},cards)[0].actions.length,2);
});

test("opponent slot mirror preserves logical indices and empty slots",()=>{
 for(let count=1;count<=5;count++){
  const own=Array.from({length:count},(_,i)=>boardSlotIndex("board",count,i));
  assert.deepEqual(Array.from({length:count},(_,i)=>boardSlotIndex("enemy",count,i)),own.map(i=>4-i));
 }
 assert.deepEqual(Array.from({length:5},(_,i)=>boardSlotIndex("enemy",5,i)),[4,3,2,1,0]);
 assert.equal(boardSlotIndex("enemy",2,2),null);
});
test("effect scene uses source rather than target",()=>{
 const logs=[{seq:2,seat:1,eventType:"EffectTriggered",sourceCardId:2,cardId:1,description:"龙娘の効果が発動"},{seq:2,seat:1,moveKind:"AttackLeader",cardId:2,description:"action"}];
 assert.deepEqual(presentationPlan(a,b,null,{logs},cards)[0].actions.map(x=>[x.kind,x.id]),[["skill","2"],["attack","2"]]);
});
