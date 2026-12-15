import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeDeck, payload, cardActions, readiness, originalCosts, extraPpStatus, loadFixture, fixtureActionMatches, replayState, cardEffects, entryCountFromMask, formName, playerFacts, accountStatsChanged, clockKey, clockRemaining, clockLogStart, clockStart, directChoicePlan, resolveOwnerName, gameAgentId, publicOwnerName, historyNameIndex, visualLog, evolutionStatus, evolutionNotices, battleVisualSnapshot, battleVisualDiff, handCapacity, publicHandGroups, handFlightPlan, lifeFeedback, equivalentHandActions, opponentActionCues, visualCardStats, statusPresentation, commandParts, matchupProfile, shouldShowMatchIntro, abilityText, abilityConditions, relatedCards, classIcon, catalogueKind, faithValues, soilCount, abilityVariables, dragPlayActions, dragPlayRoute, dragStateMatches, modeChoicePlan, dragAttackTargets, dragAttackAction, battleSettings, evolveDragTargets, endTurnWarnings, turnNoticePlan, resolveDeckClass, pollSnapshotStatus } from "./public/core.js";
test("deck URL and manual list", () => {
  const codes = [
    "ef6U",
    "f0o6",
    "f11k",
    "f1KU",
    "f1W-",
    "f1X8",
    "fDkE",
    "fPxe",
    "fbwg",
    "fndG",
    "fnsk",
    "foL-",
    "foM8",
    "gAme",
  ];
  const ids = decodeDeck(
    "https://shadowverse-wb.com/chs/deck/detail/?hash=1.5." +
      codes
        .flatMap((x) => [x, x, x])
        .slice(0, 40)
        .join("."),
  );
  assert.equal(ids[0], 10654110);
  assert.equal(ids[3], 10751110);
  assert.deepEqual(decodeDeck(ids.join(",")), ids);
});
test("invalid decks", () => {
  assert.throws(() => decodeDeck(""));
  assert.throws(() => decodeDeck(Array(40).fill(10654110).join(" ")));
});
test("mulligan and ending turn", () => {
  assert.deepEqual(payload(3, { actionType: "mulligan" }, [0, 2]), {
    actionType: "mulligan",
    expectedSeq: 3,
    returnIndices: [0, 2],
  });
  assert.deepEqual(payload(4, { actionType: "end_turn" }), {
    actionType: "end_turn",
    expectedSeq: 4,
  });
});
test("send target zero, ordered choices and version without UI fields", () => {
  const a = {
    actionType: "move",
    index: 0,
    moveKind: "Attack",
    cardId: 10654110,
    target: 0,
    targetCardId: 10751110,
  };
  assert.deepEqual(payload(9, { ...a, label: "example" }, [2, 0]), {
    ...a,
    expectedSeq: 9,
    choices: [2, 0],
  });
});

test("action readiness is separate from evolution and rejects enemy tiles", () => {
  const a=[{actionType:"move",moveKind:"Evolve",index:0},{actionType:"move",moveKind:"Play",index:"0"}];
  const c={type:"follower",attack:2};
  assert.equal(cardActions(a,"enemy",0).length,0);
  assert.equal(readiness("board",c,cardActions(a,"board",0),true),"");
  assert.equal(readiness("hand",c,cardActions(a,"hand",0),true),"ready-blue");
  assert.equal(readiness("board",c,[{moveKind:"AttackLeader"}],true),"ready-blue");
  assert.equal(readiness("board",c,[{moveKind:"Attack"}],true),"ready-yellow");
  assert.equal(readiness("board",{...c,keywords:4,playedThisTurn:true},[],true,[]),"");
  assert.equal(readiness("board",{...c,keywords:4,playedThisTurn:true,attacksThisTurn:1},[],true,[]),"");
  assert.equal(readiness("board",c,[{moveKind:"AttackLeader"}],false),"");
  assert.deepEqual(originalCosts((1<<1)|(1<<8)|(1<<24)),[1,8]);
});

test("extra PP is automatic and limited to the current stage",()=>{
  assert.equal(extraPpStatus({isSecond:true,turnCount:3},true).available,true);
  assert.equal(extraPpStatus({isSecond:true,turnCount:3,extraPpEarlyUsed:true},true).available,false);
  assert.equal(extraPpStatus({isSecond:true,turnCount:6,extraPpEarlyUsed:true},true).available,true);
  assert.equal(extraPpStatus({isSecond:true,turnCount:6,extraPpSpentThisTurn:true},true).available,false);
  assert.equal(extraPpStatus({isSecond:true,turnCount:6},false).available,false);
});

test("fixture patches retain base fields, replace arrays and match actions",()=>{
  const base={yourSeat:1,isYourTurn:true,phase:"playing",status:"playing",legalActions:[],battle:{first:{board:[],life:20},second:{board:[],hand:[],pp:6}}};
  const frames=loadFixture({frames:[{state:{battle:{second:{pp:3}}},action:{actionType:"end_turn"}},{state:{battle:{first:{life:8}}}}]},base);
  assert.equal(frames[0].state.battle.second.pp,3);
  assert.equal(frames[1].state.battle.second.pp,3);
  assert.equal(frames[1].state.battle.first.life,8);
  assert.equal(base.battle.second.pp,6);
  assert.equal(fixtureActionMatches(frames[0].action,{actionType:"end_turn"}),true);
  assert.equal(fixtureActionMatches({actionType:"move",moveKind:"Play",index:1},{actionType:"move",moveKind:"Play",index:0}),false);
  assert.throws(()=>loadFixture({battle:{first:{board:[{}]}}},base));
});

test("finished public replay converts observed fields and never creates legal actions",()=>{
 const p={board:[{index:0,cardId:12,type:"follower",attack:3,defense:2,maxDefense:5}],destroyedFollowerCardIds:[14],artifactKindCardIds:[15],crests:[],canUseExtraPp:true};
 const frame={seq:1,phase:"playing",first:p,second:p,firstHand:[{index:0,cardId:7,cost:1}],secondHand:[]};
 const r={status:"finished",handsRevealed:true,gameId:"sample",winnerSeat:0,replayFrames:[frame,frame]};
 const s=replayState(r,0,1);
 assert.equal(s.battle.first.board[0].damage,3);
 assert.equal(s.battle.first.hand[0].card.cardId,7);
 assert.deepEqual(s.legalActions,[]);
 assert.equal(s.isYourTurn,false);
 assert.equal(s.status,"playing");
 assert.equal(replayState(r,1,0).battle.winner,0);
 assert.throws(()=>replayState({...r,handsRevealed:false},0));
});


test("dynamic status keywords work for live bitsets, replay strings and granted hand effects",()=>{
 const labels=(c,z)=>cardEffects(c,z).map(e=>e.label);
 assert.deepEqual(labels({keywords:"11"}),["守护","疾驰","毁灭"]);
 assert.deepEqual(labels({keywords:"Ward, Rush, Bane"}),["守护","突进","毁灭"]);
 assert.deepEqual(labels({keywords:"守護、疾馳"}),["守护","疾驰"]);
 assert.deepEqual(labels({kwMod:"2",atkMod:1,defMod:2},"hand"),["疾驰","身材修正 +1/+2"]);
 assert.equal(labels({keywords:2048,tempAttack2:true}).filter(x=>x==="2次攻击").length,1);
 assert.ok(labels({isSuperEvolved:true,markedForDestroy:true,grantOppTurnEndDestroy:true}).includes("对手回合结束时破坏"));
 assert.deepEqual(labels({keywords:"Unrecognized"}),["关键词：Unrecognized"]);
 assert.deepEqual(labels({keywords:"None"}),[]);
});

test("official simplified keywords, additional field states and mask",()=>{
 const labels=(c,z)=>cardEffects(c,z).map(e=>e.label);
 assert.deepEqual(labels({keywords:"8, Drain"}),["虹吸","关键词：8"]);
 assert.deepEqual(labels({keywords:8|16|256|512}),["毁灭","虹吸","威慑","潜行"]);
 assert.ok(labels({stackCount:"3",countdown:"0",actedThisTurn:true}).includes("吟唱 0"));
 assert.ok(labels({fusedThisTurn:true},"hand").includes("本回合已融合"));
 assert.equal(entryCountFromMask(String((7<<24)|256)),7);
 assert.equal(entryCountFromMask(null),null);
 assert.equal(formName({form:"amulet"}),"结晶");
 assert.equal(playerFacts({maxLife:"25",combo:"0"}).find(x=>x.label==="连击").value,"0");
 assert.equal(readiness("board",{type:"follower",attack:0,keywords:4,playedThisTurn:true},[],true,[]),"");
});

test("settlement sync detects rating or record changes without mistaking number strings for updates",()=>{
  const before={rating:1500,wins:3,losses:2};
  assert.equal(accountStatsChanged(before,{rating:"1500",wins:"3",losses:2}),false);
  assert.equal(accountStatsChanged(before,{rating:1510,wins:4,losses:2}),true);
  assert.equal(accountStatsChanged(before,{rating:1500,wins:3,losses:3}),true);
  assert.equal(accountStatsChanged(before,undefined),false);
});

test("mulligan submits absolute hand positions even if ability choices are empty",()=>{
 assert.deepEqual(payload(7,{actionType:"mulligan",choices:[]},[0,2,3]),{expectedSeq:7,actionType:"mulligan",returnIndices:[0,2,3]});
 assert.deepEqual(payload(8,{actionType:"mulligan",choices:[]},[]),{expectedSeq:8,actionType:"mulligan",returnIndices:[]});
});

test("inactivity countdown keeps the same deadline on refresh and failed actions",()=>{
 const state={gameId:"g",seq:3,yourSeat:1,phase:"playing",status:"playing",isYourTurn:true};
 const c=clockStart(state,null,10000);
 assert.equal(clockRemaining(c.start,70000),240);
 assert.equal(clockStart({...state},c,80000).start,10000);
 assert.equal(clockStart({...state,seq:4},c,90000,89000).start,89000);
 assert.equal(clockKey({...state,isYourTurn:false}),null);
 assert.equal(clockRemaining(c.start,400000),0);
 assert.equal(clockLogStart([{seq:3,createdAt:"1970-01-01T00:00:05Z"}],3,10000),5000);
 assert.equal(clockLogStart([{seq:2,createdAt:"1970-01-01T00:00:05Z"}],3,10000),null);
 const m=clockStart({...state,phase:"mulligan"},null,10000);
 assert.equal(clockStart({...state,phase:"mulligan",seq:4},m,90000).start,10000);
});

test("single-target ability maps candidate ordinal to visible board position",()=>{
 const cat=["猫咪走绳师",5,4,5,"【入场曲】选择对手的战场上的1个随从，对其造成3点伤害。召唤1个『骸骨士兵』。\n【进化时】发动与【入场曲】相同的能力。"];
 const other={board:[{type:"amulet"},{type:"follower",keywords:0},{type:"follower",keywords:"0"}]};
 const a={actionType:"move",moveKind:"Play",index:0,choices:[0,"1"]};
 const me={board:[],hand:[]};
 const p=directChoicePlan(a,cat,me,other);
 assert.deepEqual(p.targets,[{index:1,ordinal:0},{index:2,ordinal:1}]);
 assert.deepEqual(payload(7,a,[p.targets[1].ordinal]).choices,[1]);
 assert.equal(directChoicePlan({...a,choices:[0]},cat,me,other),null);
 assert.equal(directChoicePlan({...a,choices:[0,1]},cat,me,{board:[{type:"follower"},{type:"follower",keywords:128}]}),null);
 assert.equal(directChoicePlan(a,["x",1,1,1,"【入场曲】选择对手的战场上的1个随从，破坏该随从。选择自己的1张手牌，舍弃该手牌。"],me,other),null);
 assert.deepEqual(directChoicePlan({...a,moveKind:"Evolve"},cat,me,other).targets,p.targets);
 assert.equal(directChoicePlan({...a,moveKind:"SuperEvolve"},["x",1,1,1,cat[4]+"\n【超进化时】选择2个随从。"],me,other),null);
});

test("owner name fallback matches exact agent id and rejects missing or unrelated metadata",()=>{
 const a={id:"a",name:"Agent"};
 assert.equal(resolveOwnerName({...a,ownerName:" Owner "}),"Owner");
 assert.equal(resolveOwnerName(a,{agent:{agentId:"A",ownerName:"Public owner"}}),"Public owner");
 assert.equal(resolveOwnerName(a,{agent:{agentId:"b",ownerName:"Other"}}),"");
 assert.equal(resolveOwnerName(a,{agent:{agentId:"a",ownerName:"  "}}),"");
 assert.equal(resolveOwnerName(null),"");
});

test("public opponent metadata uses exact game ID and seat, not a display name",()=>{
 const a="01234567-89ab-cdef-0123-456789abcdef", b="11234567-89ab-cdef-0123-456789abcdef";
 const games=[{gameId:"other",firstAgentId:b,secondAgentId:a},{gameId:"game",firstAgentId:a,secondAgentId:b}];
 assert.equal(gameAgentId(games,"game",1,a),b);
 assert.equal(gameAgentId(games,"game",0,b),a);
 assert.equal(gameAgentId(games,"game",1,b),"");
 assert.equal(gameAgentId(games,"missing",1,a),"");
 assert.equal(publicOwnerName(b,{agent:{agentId:b,ownerName:"Public name"}}),"Public name");
 assert.equal(publicOwnerName(b,{agent:{agentId:a,ownerName:"Wrong"}}),"");
});

test("history logs use exact Japanese card aliases and official Chinese names",()=>{
 const cards={1:["末日变换·格莫瑞",2,2,2,"","a","b","","ドゥームズチェンジ・グレモリー"],2:["猫咪走绳师",5,4,5,"","c","d","","タイトロープキャット"],3:["格莫瑞",1,1,1,"","","","","グレモリー"]};
 const idx=historyNameIndex(cards);
 const r=visualLog({description:"ドゥームズチェンジ・グレモリーを進化"},cards,idx);
 assert.deepEqual(r.ids,["1"]);assert.equal(r.text,"末日变换·格莫瑞 进化");assert.equal(r.evolved,true);
 assert.deepEqual(visualLog({description:"タイトロープキャットをプレイ"},cards,idx).ids,["2"]);
 assert.equal(visualLog({description:"後攻がターン終了"},cards,idx).text,"后手结束回合");
 assert.deepEqual(visualLog({description:"未知のカードをプレイ"},cards,idx).ids,[]);
 assert.deepEqual(visualLog({description:"タイトロープキャットとドゥームズチェンジ・グレモリー"},cards,idx).ids,["2","1"]);
 assert.deepEqual(visualLog({description:"グレモリー"}, {...cards,4:["别的卡",0,0,0,"","","","","グレモリー"]}).ids,[]);
});

test("evolution unlock is independent of board targets, shared turn use and seat",()=>{
 const p={turnCount:4,ep:2,sep:2,board:[],evolvedThisTurn:false};
 let s=evolutionStatus(p,[],true,true);
 assert.equal(s.ep.unlocked,true);assert.equal(s.ep.ready,true);assert.equal(s.ep.legal,false);
 assert.equal(s.sep.ready,false);
 assert.equal(evolutionStatus(p,[],true,false).ep.ready,false);
 assert.equal(evolutionStatus({...p,turnCount:5},[],true,false).ep.ready,true);
 assert.equal(evolutionStatus({...p,turnCount:6},[],true,true).sep.ready,true);
 assert.equal(evolutionStatus({...p,turnCount:6},[],true,false).sep.ready,false);
 assert.equal(evolutionStatus({...p,turnCount:7},[],true,false).sep.ready,true);
 assert.equal(evolutionStatus({...p,turnCount:6,evolvedThisTurn:true},[],true,true).ep.ready,false);
 assert.equal(evolutionStatus({...p,turnCount:6,evolvedThisTurn:true},[],true,true).sep.ready,false);
 assert.equal(evolutionStatus({...p,ep:0},[],true,true).ep.ready,false);
 assert.equal(evolutionStatus(p,[],false,true).ep.ready,false);
 assert.equal(evolutionStatus(p,[{moveKind:"Evolve"}],true,true).ep.legal,true);
 const seen=new Set();
 assert.deepEqual(evolutionNotices(s,false,seen),[]);
 assert.deepEqual(evolutionNotices(s,true,seen),["进化解禁"]);
 assert.deepEqual(evolutionNotices(s,true,seen),[]);
 s=evolutionStatus({...p,turnCount:6},[],true,true);
 assert.deepEqual(evolutionNotices(s,true,seen),["超进化解禁"]);
 assert.deepEqual(evolutionNotices(s,true,seen),[]);
});

test("EP and SEP stock stays filled after unlock independently of turn, target, or shared action use",()=>{
 const p={turnCount:6,ep:1,sep:2,evolvedThisTurn:true,board:[]};
 let s=evolutionStatus(p,[],true,true);
 assert.equal(s.ep.lit,true);assert.equal(s.sep.lit,true);
 assert.equal(s.ep.ready,false);assert.equal(s.sep.legal,false);
 s=evolutionStatus(p,[],false,true);
 assert.equal(s.ep.lit,true);assert.equal(s.sep.lit,true);
 assert.equal(evolutionStatus({...p,ep:0},[],true,true).ep.lit,false);
 assert.equal(evolutionStatus({...p,turnCount:5},[],true,true).sep.lit,false);
 assert.equal(evolutionStatus({...p,turnCount:6},[],true,false).sep.lit,false);
 assert.equal(evolutionStatus({...p,turnCount:7},[],true,false).sep.lit,true);
 const seen=new Set();
 assert.deepEqual(evolutionNotices(evolutionStatus(p,[],true,true),true,seen),["进化解禁","超进化解禁"]);
 assert.deepEqual(evolutionNotices(evolutionStatus(p,[],true,true),true,seen),[]);
});

test("battle visual diff is read-only and separates public net changes from action attribution",()=>{
 const unit=(id,attack=2,hp=3)=>({card:{cardId:id},type:"follower",attack,maxDefense:hp,damage:0});
 const make=()=>({gameId:"g",yourSeat:1,isYourTurn:true,phase:"playing",status:"playing",battle:{
   first:{life:20,pp:3,handCount:4,board:[unit(1),unit(2)]},
   second:{life:20,pp:5,turnCount:6,handCount:2,board:[unit(3)],hand:[{card:{cardId:7}},{card:{cardId:8}}]}}});
 const old=make(),before=battleVisualSnapshot(old),next=make();
 next.battle.first.life=17;next.battle.first.board=[{...unit(2),damage:1}];
 next.battle.second.board=[{...unit(3,5,6),isSuperEvolved:true},unit(9)];
 next.battle.second.hand=[{card:{cardId:8}},{card:{cardId:10}}];
 const events=battleVisualDiff(before,battleVisualSnapshot(next));
 assert.ok(events.some(e=>e.kind==="life"&&e.zone==="enemy"&&e.delta===-3));
 assert.ok(events.some(e=>e.kind==="leave"&&e.id==="1"&&e.oldIndex===0));
 assert.ok(events.some(e=>e.kind==="stats"&&e.id==="2"&&e.index===0&&e.hp===-1));
 assert.ok(events.some(e=>e.kind==="evolve"&&e.id==="3"&&e.level===2));
 assert.ok(events.some(e=>e.kind==="enter"&&e.id==="9"));
 assert.ok(events.some(e=>e.kind==="handNew"&&e.id==="10"));
 assert.deepEqual(battleVisualDiff(before,before),[]);
 assert.deepEqual(battleVisualDiff(before,battleVisualSnapshot({...next,gameId:"other"})),[]);
 assert.equal(battleVisualSnapshot({...next,phase:"mulligan"}),null);
 const twins=make();twins.battle.first.board=[unit(1),unit(1)];
 const single=make();single.battle.first.board=[{...unit(1),damage:2}];
 const ambiguous=battleVisualDiff(battleVisualSnapshot(twins),battleVisualSnapshot(single));
 assert.ok(ambiguous.some(e=>e.kind==="copies"&&e.delta===-1));
 assert.ok(!ambiguous.some(e=>e.zone==="enemy"&&["leave","stats"].includes(e.kind)));
 assert.equal(old.battle.first.life,20);
});

test("hand visibility detects duplicate gains and preserves unknown public data",()=>{
 const card=id=>({card:{cardId:id}});
 const make=()=>({gameId:"g",yourSeat:1,isYourTurn:true,phase:"playing",status:"playing",battle:{
   first:{handCount:4,deckCount:30,publicHand:[card(2)],board:[]},
   second:{handCount:8,deckCount:30,hand:[card(1)],board:[]}}});
 const a=make(),b=make();b.battle.first.publicHand.push(card(2),card(3));b.battle.second.hand.push(card(1));b.battle.second.handCount=9;b.battle.second.deckCount=28;
 const d=battleVisualDiff(battleVisualSnapshot(a),battleVisualSnapshot(b));
 assert.ok(d.some(x=>x.kind==="handNew"&&x.id==="1"&&x.count===1&&x.index===null));
 assert.ok(d.some(x=>x.kind==="publicHandNew"&&x.id==="2"&&x.count===1));
 assert.ok(d.some(x=>x.kind==="handFull"&&x.zone==="board"));
 assert.ok(d.some(x=>x.kind==="overflowRisk"&&x.zone==="board"));
 delete a.battle.first.publicHand;
 assert.ok(!battleVisualDiff(battleVisualSnapshot(a),battleVisualSnapshot(b)).some(x=>x.kind==="publicHandNew"));
 assert.deepEqual(publicHandGroups([card(2),{cardId:2},card(3)]),[{id:"2",count:2},{id:"3",count:1}]);
 assert.equal(publicHandGroups(null),null);
 assert.equal(handCapacity(8).tone,"warn");assert.equal(handCapacity(9).tone,"full");
});

test("hand flights group duplicate gains without exposing hidden cards or duplicating counts",()=>{
 const plan=handFlightPlan([{kind:"handNew",zone:"hand",id:"1",count:2,index:null},{kind:"handCount",zone:"board",delta:2},{kind:"publicHandNew",zone:"enemy",id:"2",count:1},{kind:"handCount",zone:"enemy",delta:3}]);
 assert.deepEqual(plan,[{zone:"own",id:"1",count:2,index:null},{zone:"enemy",id:"2",count:1,index:null},{zone:"enemy",id:null,count:2,index:null}]);
 assert.deepEqual(handFlightPlan([{kind:"handCount",zone:"enemy",delta:-2},{kind:"handFull",zone:"board"}]),[]);
 assert.deepEqual(handFlightPlan([{kind:"publicHandNew",zone:"enemy",id:"2",count:1},{kind:"handCount",zone:"enemy",delta:0}]),[{zone:"enemy",id:"2",count:1,index:null}]);
});

test("life feedback reports exact before and after HP without inventing attack attribution",()=>{
 const make=(own,enemy,status="playing")=>battleVisualSnapshot({gameId:"g",yourSeat:1,isYourTurn:true,phase:"playing",status,battle:{first:{life:enemy,board:[]},second:{life:own,board:[]}}});
 const d=lifeFeedback(battleVisualDiff(make(13,20),make(4,22)));
 assert.deepEqual(d,[{zone:"board",before:13,after:4,delta:-9,critical:true,lethal:false},{zone:"enemy",before:20,after:22,delta:2,critical:false,lethal:false}]);
 assert.equal(lifeFeedback(battleVisualDiff(make(4,22),make(0,22,"finished")))[0].lethal,true);
 assert.deepEqual(lifeFeedback(battleVisualDiff(make(4,22),make(4,22))),[]);
 assert.deepEqual(lifeFeedback([{kind:"life",zone:"board",delta:-2}]),[]);
});

test("equivalent hand copies share an existing authorized play, never an invented source index",()=>{
 const x={card:{cardId:1,form:"base"},costModifier:0,boosts:0}, y={...x,costModifier:-1};
 const a={actionType:"move",moveKind:"Play",index:0,cardId:1},f={...a,moveKind:"Fuse",target:1};
 assert.deepEqual(equivalentHandActions([a,f],[x,{...x},y],1),[a]);
 assert.deepEqual(equivalentHandActions([a,f],[x,{...x},y],2),[]);
 assert.deepEqual(equivalentHandActions([f],[x,{...x}],1),[]);
 const b={...a,index:1};assert.deepEqual(equivalentHandActions([a,b],[x,{...x}],1),[b]);
 assert.equal(equivalentHandActions([a],[x,{...x}],1)[0],a);
});
test("opponent action cues only use public logs in the requested sequence range",()=>{
 const cards={1:["猫咪走绳师",5,4,5,"","x",null,"","タイトロープキャット"]};
 const l={seq:3,seat:0,description:"タイトロープキャットをプレイ"};
 const cues=opponentActionCues([{...l,seq:1},{...l,seat:1},l,l,{...l,seq:5}],2,4,1,cards);
 assert.deepEqual(cues,[{seq:3,label:"使用卡牌",id:"1",text:"猫咪走绳师 使用",enemy:true}]);
 assert.deepEqual(opponentActionCues(null,2,4,1,cards),[]);
});

test("visual status compares printed stats, separates damage, and does not invent a buff source",()=>{
 const c={card:{cardId:1,form:"base"},type:"follower",attack:5,maxDefense:3,damage:0,isEvolved:true,keywords:4|8|16};
 const printed=["骑士",0,1,1];
 const p=statusPresentation(c,printed,"board");
 assert.equal(p.stats.atkDelta,4);assert.equal(p.stats.hpDelta,2);
 assert.equal(p.stats.atkTone,"stat-up");assert.equal(p.stats.hpTone,"stat-up");
 assert.equal(p.rows.find(x=>x.label==="已进化").source,"self");
 assert.equal(p.rows.find(x=>x.label==="毁灭").source,null);
 assert.equal(p.badges.length,3);assert.equal(p.overflow,0);
 assert.equal(visualCardStats({...c,damage:1},printed).hpTone,"stat-damaged");
 assert.equal(visualCardStats({...c,card:{cardId:1,form:"amulet"}},printed).atkDelta,null);
 const h=statusPresentation({card:{cardId:1},atkMod:2,defMod:1,costModifier:-1,kwMod:8},["测试",4,2,2],"hand");
 assert.equal(h.stats.cost,3);assert.equal(h.stats.attack,4);assert.equal(h.stats.hp,3);
 assert.equal(h.rows.find(x=>x.label==="毁灭").source,"unknown");
 assert.equal(visualCardStats({card:{cardId:1},type:"follower",attack:5,maxDefense:3,damage:0},[]).atkDelta,null);
 assert.equal(statusPresentation({countdown:3,keywords:0},[]).badges.length,0);
});
test("state differences expose gained and lost effects without assigning a source",()=>{
 const make=keywords=>battleVisualSnapshot({gameId:"effects",yourSeat:0,isYourTurn:true,phase:"playing",battle:{first:{board:[{card:{cardId:1},type:"follower",attack:1,maxDefense:1,damage:0,keywords}]},second:{board:[]}}});
 const d=battleVisualDiff(make(1),make(8|16)).find(x=>x.kind==="effects");
 assert.deepEqual(d.gained,["毁灭","虹吸"]);assert.deepEqual(d.lost,["守护"]);
});

test("non-command buttons are ignored rather than splitting undefined",()=>{
 assert.equal(commandParts(undefined),null);assert.equal(commandParts(""),null);
 assert.deepEqual(commandParts("card:hand:2"),["card","hand","2"]);
});
test("match intro preserves rating and unknown fields; only auto-shows for a new mulligan",()=>{
 const p=matchupProfile({name:"梦魇",deckClass:"Nightmare",rating:1622,isProvisional:true},1);
 assert.equal(p.deckClass,"夜魔");assert.equal(p.rating,1622);assert.equal(p.seat,"后手");
 assert.equal(matchupProfile({},0).rating,null);assert.equal(matchupProfile({},0).deckClass,"未取得");
 const g={gameId:"g",phase:"mulligan_first",status:"playing"};
 assert.equal(shouldShowMatchIntro(g,null),true);assert.equal(shouldShowMatchIntro(g,"g"),false);
 assert.equal(shouldShowMatchIntro({...g,phase:"playing"},null),false);
 assert.equal(shouldShowMatchIntro({...g,status:"finished"},null),false);
});

test("official ability metadata drives conditional highlights without changing legal moves",()=>{
 const text="【入场曲】召唤。 【协作_20】追加效果。\n【爆能强化_7】强化。";
 const ops=[{actionType:"move",moveKind:"Play",index:0}];
 assert.equal(abilityConditions(text,{rally:20,pp:6},ops).active,true);
 assert.equal(abilityConditions(text,{rally:19,pp:6},ops).active,false);
 assert.equal(abilityConditions(text,{rally:20,pp:9},[]).active,false);
 assert.equal(abilityConditions(text,{rally:0,pp:7},ops).enhance,7);
 assert.equal(abilityConditions(text,{},ops).rows[0].met,null);
 assert.equal(abilityText(["a",0,0,0,"旧",null,null,"",null,{skillText:"<color=Keyword>【协作_20】</color>效果<hr>下一段"}]),"【协作_20】效果\n下一段");
 const cat={1:["A",0,0,0,"加入『B』"],2:["B"],3:["C"]};
 assert.deepEqual(relatedCards("1",cat[1],cat),["2"]);
 assert.deepEqual(relatedCards("1",[...cat[1],null,null,null,null,{relatedCardIds:["3"]}],cat),["3","2"]);
 assert.equal(classIcon("Nightmare"),"nightmare");assert.equal(classIcon("超越者"),"nemesis");
});

test("fanfare previews use current official conditions and exclude later triggers",()=>{
 const ops=[{actionType:"move",moveKind:"Play",index:0}];
 const p=(t,me,enemy={})=>abilityConditions(t,me,ops,enemy);
 const mac="【入场曲】【唤灵_10】召唤3个『腐臭的僵尸』。\n自己的亡者·随从进入战场时，若为自己的回合，则使其+1/+0。";
 const cat="【入场曲】【唤灵_4】本随从进化。\n本随从进化时，将1张『天眼深渊』加入手牌。";
 const rabbit="【入场曲】若自己的主战者的生命值大于对手的主战者的生命值，则召唤2个『蝙蝠』。\n【进化时】发动与【入场曲】相同的能力。";
 assert.equal(p(mac,{graveyardCount:9}).active,false);
 assert.equal(p(mac,{graveyardCount:10}).active,true);
 assert.equal(p(cat,{graveyardCount:3}).active,false);
 assert.equal(p(cat,{graveyardCount:4}).active,true);
 assert.equal(p(rabbit,{life:13},{life:12}).active,true);
 assert.equal(p(rabbit,{life:13},{life:13}).active,false);
 assert.equal(p(rabbit,{life:12},{life:13}).active,false);
 assert.equal(p(rabbit,{life:20},{}).rows[0].met,null);
 assert.equal(p("【入场曲】抽取1张卡牌。\n【进化时】【唤灵_4】强化。",{graveyardCount:20}).active,false);
 assert.equal(p("【入场曲】抽取1张卡牌。\n自己的回合结束时，【连击_3】抽牌。",{combo:8}).active,false);
 assert.equal(p("【入场曲】【连击_3】抽取1张卡牌。",{combo:2}).active,true);
 assert.equal(p("【入场曲】若为【觉醒】，则抽取1张卡牌。",{maxPp:7}).active,true);
 assert.equal(p("【入场曲】若自己的战场上的护符的张数为3张或以上，则本随从进化。",{board:[{type:"amulet"},{type:"amulet"},{type:"amulet"}]}).active,true);
 assert.equal(p("【入场曲】若自己的牌组中没有重复卡牌，则强化。",{}).active,false);
 assert.equal(abilityConditions(mac,{graveyardCount:10},[]).active,false);
 assert.equal(p("【入场曲】召唤1个『A』。【协作_20】追加。",{rally:20}).active,true);
 assert.equal(p("【爆能强化_7】强化。",{pp:7}).enhance,7);
});

test("all-class regression: spell thresholds, spellboost, soil, faith, and deferred triggers",()=>{
 const ops=[{actionType:"move",moveKind:"Play",index:0}];
 const spell={zone:"hand",kind:"spell",card:{card:{form:"base"}}};
 const p=(s,me,ctx=spell)=>abilityConditions(s,me,ops,{},ctx);
 for(const [kw,field] of [["连击","combo"],["协作","rally"],["唤灵","graveyardCount"]]){
   const text="抽取1张卡牌。【"+kw+"_3】改为2张。",offset=kw==="连击"?1:0;
   assert.equal(p(text,{[field]:2-offset}).active,false);
   assert.equal(p(text,{[field]:3-offset}).active,true);
   assert.equal(p(text,{}).active,false);
 }
 assert.equal(p("若为【觉醒】，则抽牌。",{maxPp:7}).active,true);
 assert.equal(p("自己的回合结束时，【连击_3】抽牌。",{combo:9}).active,false);
 assert.equal(p("【进化时】【唤灵_3】抽牌。",{graveyardCount:9}).active,false);
 const text="X起始为0。\n【魔力增幅时】使本卡牌的X+1。\n【入场曲】若X为10或以上，则抽牌。若为20或以上，则回复生命。";
 for(const boosts of [0,9,10,19,20]){
   const r=p(text,{}, {zone:"hand",kind:"follower",card:{boosts}});
   assert.equal(r.active,boosts>=10);assert.equal(r.variables.X,boosts);
   assert.equal(r.rows[1].met,boosts>=20);
 }
 assert.equal(p("X起始为0。\n【魔力增幅时】使本卡牌的X+1。之后，若X为5或以上，则变身。\n抽牌。",{}, {...spell,card:{boosts:5}}).active,false);
 assert.equal(abilityVariables("X起始为2。\n【魔力增幅时】使本卡牌的X+1。",{}, {card:{boosts:4}},true).X,6);
 const catalogue={90031210:["大地之魔片",0,0,0,"【土之印】"],90001210:["神域的物证",0,0,0,"【证据】"]};
 const board=[{type:"amulet",card:{cardId:90031210},stackCount:2},{type:"amulet",card:{cardId:90001210},stackCount:9}];
 assert.equal(soilCount({board},catalogue),2);
 assert.equal(soilCount({board:[{type:"amulet",card:{cardId:999},stackCount:4}]},catalogue),null);
 assert.equal(p("【土之秘术_2】抽牌。",{board},{...spell,catalogue}).active,true);
 assert.equal(p("【土之秘术_3】抽牌。",{board},{...spell,catalogue}).active,false);
 assert.equal(p("【模式】选择1个能力发动。\n（1）【土之秘术_2】抽牌。",{board},{...spell,catalogue}).active,false);
 assert.deepEqual(faithValues({crests:[{definition:"信仰",faith:0}]}),[{name:"信仰",value:0}]);
 assert.equal(p("【入场曲】信仰值-10，抽牌。",{crests:[{faith:10}]}).active,false);
 assert.equal(catalogueKind("10212310",["法术",2,0,0]),"spell");
 assert.equal(catalogueKind("10012110",["随从",1,1,1]),"follower");
 assert.equal(catalogueKind("90031210",catalogue[90031210]),"amulet");
 assert.equal(catalogueKind("10212310",["未知",2,1,1]),null);
 assert.equal(p("【入场曲】若本回合中自己【启动】过证据·护符，则召唤。",{actedEvidenceThisTurn:true}).active,true);
 assert.equal(p("【协作_3】抽牌。",{rally:5},{...spell,card:{card:{form:"amulet"}}}).active,false);
});

test("drag to play only routes server-authorized moves and rejects stale or invalid drops",()=>{
 const card={card:{cardId:1}},hand=[card,{...card}];
 const a={actionType:"move",moveKind:"Play",index:0,cardId:1,choices:[]};
 const fuse={...a,moveKind:"Fuse",target:1},enhanced={...a,moveKind:"PlayEnhanced"};
 assert.deepEqual(dragPlayActions([a,fuse],hand,0),[a]);
 assert.deepEqual(dragPlayActions([a],hand,1),[a]);
 assert.deepEqual(dragPlayActions([fuse],hand,0),[]);
 assert.deepEqual(dragPlayActions([a],hand,-1),[]);
 assert.equal(dragPlayRoute([a]),"send");
 assert.equal(dragPlayRoute([{...a,choices:null}]),"resolve");
 assert.equal(dragPlayRoute([{...a,choices:[0,1]}]),"resolve");
 assert.equal(dragPlayRoute([a,enhanced]),"choose");
 assert.equal(dragPlayRoute([]),"cancel");
 assert.equal(dragPlayRoute([{...a,choices:null}],true),"send");
 const g={gameId:"g",seq:4,phase:"playing",status:"playing",isYourTurn:true};
 assert.equal(dragStateMatches(g,g),true);
 for(const patch of [{seq:5},{gameId:"other"},{isYourTurn:false},{status:"finished"},{phase:"mulligan_first"}])assert.equal(dragStateMatches(g,{...g,...patch}),false);
});

test("enhanced target selection and official mode labels use relative choices",()=>{
 const a={actionType:"move",moveKind:"PlayEnhanced",index:0,choices:[0,1,2,3]};
 const enemy={board:[{type:"follower"},{type:"amulet"},...Array.from({length:3},()=>({type:"follower"}))]};
 const strategist=["暴烈的参谋",4,2,1,"【入场曲】选择对手的战场上的1个随从，破坏该随从。\n【爆能强化_6】回复自己3点能量点。将1张『勇烈的士兵』加入手牌。"];
 const plan=directChoicePlan(a,strategist,{},enemy);
 assert.deepEqual(plan.targets,[{index:0,ordinal:0},{index:2,ordinal:1},{index:3,ordinal:2},{index:4,ordinal:3}]);
 assert.equal(directChoicePlan(a,[...strategist.slice(0,4),strategist[4]+"\n【爆能强化_9】本随从进化。"],{},enemy),null);
 assert.equal(directChoicePlan({...a,choices:[0,1]},strategist,{},enemy),null);
 const gold=["闪耀的金币",0,0,0,"【模式】选择1个能力发动。\n（1）抽取1张卡牌。\n（2）对对手的战场上的随机1个随从造成2点伤害。",null,null,"",null,{skillText:"【<color=Keyword>模式</color>】选择1个能力发动。\n<ridx=0>（1）抽取1张卡牌。</ridx>\n<ridx=1>（2）对对手的战场上的随机1个随从造成2点伤害。</ridx>"}];
 const move={...a,moveKind:"Play",choices:[0,1]};
 assert.deepEqual(modeChoicePlan(move,gold),{options:[{ordinal:0,text:"抽取1张卡牌。"},{ordinal:1,text:"对对手的战场上的随机1个随从造成2点伤害。"}],simple:true});
 assert.equal(modeChoicePlan({...move,choices:[0]},gold),null);
 assert.equal(modeChoicePlan({...move,choices:[1,2]},gold),null);
 assert.equal(modeChoicePlan(move,gold.slice(0,9)),null);
});

test("drag attacks respect exact server targets, rush, guard, and slot indexes",()=>{
 const own=[{type:"amulet"},{type:"follower",keywords:4},{type:"follower"}];
 const enemy=[{type:"amulet"},{type:"follower"},{type:"follower"}];
 const hit={actionType:"move",moveKind:"Attack",index:1,target:2};
 const face={actionType:"move",moveKind:"AttackLeader",index:2};
 const other={...hit,index:2,target:1};
 const ops=[hit,face,other,{...hit,target:0},{...hit,target:99},{...hit,target:null},{...hit,moveKind:"Evolve"}];
 assert.deepEqual(dragAttackTargets(ops,own,enemy,1),[{zone:"enemy",index:2,action:hit}]);
 assert.equal(dragAttackAction(ops,own,enemy,1,"enemy",2),hit);
 assert.equal(dragAttackAction(ops,own,enemy,1,"leader",null),null);
 assert.equal(dragAttackAction(ops,own,enemy,1,"enemy",1),null);
 assert.equal(dragAttackAction(ops,own,enemy,1,"enemy",0),null);
 assert.equal(dragAttackAction(ops,own,enemy,2,"leader",null),face);
 assert.equal(dragAttackAction(ops,own,enemy,2,"enemy",1),other);
 assert.deepEqual(dragAttackTargets([{...hit,index:0}],own,enemy,0),[]);
 assert.deepEqual(dragAttackTargets([hit,{...hit}],own,enemy,1),[]);
 assert.deepEqual(dragAttackTargets([],own,enemy,1),[]);
 assert.equal(dragAttackAction([],own,enemy,2,"leader",null),null);
 assert.deepEqual(payload(9,hit),{expectedSeq:9,actionType:"move",moveKind:"Attack",index:1,cardId:undefined,target:2,targetCardId:undefined,choices:[]});
});

test("super evolution target, orb drag, end warnings and turn notice",()=>{
 const enemy={board:[{type:"follower"},{type:"amulet"},{type:"follower"}]},me={board:[{type:"follower"},{type:"amulet"}],pp:2,hand:[{card:{cardId:1}},{card:{cardId:2}}],isSecond:true,turnCount:4};
 const a={actionType:"move",moveKind:"SuperEvolve",index:0,choices:[0,1]};
 const card=["宽严的音帅·塞扎尔",7,5,7,"【入场曲】召唤2个『铁甲骑士』。\n【守护】\n【超进化时】选择对手的战场上的1个随从，破坏该随从。"];
 assert.deepEqual(directChoicePlan(a,card,me,enemy).targets,[{index:0,ordinal:0},{index:2,ordinal:1}]);
 assert.deepEqual(directChoicePlan({...a,choices:[0]},card,me,{board:[{type:"follower"}]}).targets,[{index:0,ordinal:0}]);
 assert.equal(directChoicePlan(a,[...card.slice(0,4),card[4]+"\n【进化时】选择自己的战场上的1个随从，使其进化。"],me,enemy),null);
 assert.deepEqual(evolveDragTargets([a],me.board,"SuperEvolve"),[{index:0,zone:"board",action:a}]);
 assert.deepEqual(evolveDragTargets([a],me.board,"Evolve"),[]);
 const ops=[{actionType:"move",moveKind:"Attack",index:0,target:0},{actionType:"move",moveKind:"AttackLeader",index:0},{actionType:"move",moveKind:"Play",index:0},{actionType:"move",moveKind:"Play",index:1},{actionType:"move",moveKind:"Fuse",index:1},{actionType:"move",moveKind:"Act",index:1}];
 const cat={1:["a",2],2:["b",3]};
 const w=endTurnWarnings(ops,me,cat);
 assert.deepEqual(w.map(x=>[x.key,x.count]),[["end-attack",1],["end-play",1],["end-extra",1],["end-fuse",1],["end-act",1]]);
 assert.deepEqual(endTurnWarnings(ops,me,cat,()=>false),[]);
 const state={gameId:"g",yourSeat:1,isYourTurn:true,status:"playing",phase:"playing",battle:{first:{turnCount:4},second:{turnCount:4}}};
 const p=turnNoticePlan(state);
 assert.equal(p.subtitle,"进化解禁");assert.equal(p.own,true);
 assert.equal(turnNoticePlan(state,p.key),null);
 assert.equal(turnNoticePlan({...state,isYourTurn:false}).subtitle,"离进化解禁还有 1 回合");
 assert.equal(turnNoticePlan({...state,battle:{...state.battle,second:{turnCount:5}}}).subtitle,"离超进化解禁还有 1 回合");
 assert.equal(turnNoticePlan({...state,battle:{...state.battle,second:{turnCount:6}}}).subtitle,"超进化解禁");
 assert.equal(turnNoticePlan({...state,status:"finished"}),null);
});

test("class icons survive absent class labels and exact deck fallback",()=>{
 assert.equal(resolveDeckClass({deckClass:"ロイヤル"}),"royal");
 assert.equal(resolveDeckClass({deckClass:"皇家護衛"}),"royal");
 assert.equal(resolveDeckClass({deckCardIds:[10824110,10401120]}),"royal");
 assert.equal(resolveDeckClass({deckCardIds:[10824110,10831110]}),"");
 assert.equal(resolveDeckClass({deckCardIds:[10401120]}),"");
 assert.equal(resolveDeckClass({deckCardIds:[10824110,999]}),"");
 assert.equal(resolveDeckClass({deckClass:"unknown"},{deckClass:"Witch"}),"witch");
 assert.equal(resolveDeckClass({deckCards:[{cardId:10824110}]}),"royal");
 assert.equal(classIcon(matchupProfile({deckCardIds:[10824110]},1).deckClass),"royal");
 assert.equal(classIcon(matchupProfile({deckClass:"Nightmare"},1).deckClass),"nightmare");
});

test("mode labels support automatic prefixes, repeated fanfares and separate evolution sections",()=>{
 const a={moveKind:"Play",choices:[0,1]},raw="【<color=Keyword>入场曲</color>】召唤3个『<color=Keyword>骑士</color>』。【<color=Keyword>模式</color>】选择1个能力发动。\n<ridx=0>（1）使自己的战场上的其他所有随从+1/+0且获得【<color=Keyword>突进</color>】。</ridx>\n<ridx=1>（2）使自己的战场上的其他所有随从+0/+1且获得【<color=Keyword>守护</color>】。</ridx>";
 const c=["响爪分队长",5,3,2,"",null,null,"",null,{skillText:raw,evoSkillText:raw}];
 const p=modeChoicePlan(a,c);
 assert.equal(p.simple,true);assert.equal(p.options[0].text,"使自己的战场上的其他所有随从+1/+0且获得【突进】。");assert.equal(p.options[1].text,"使自己的战场上的其他所有随从+0/+1且获得【守护】。");
 const withRaw=s=>[...c.slice(0,9),{skillText:s,evoSkillText:s}];
 assert.equal(modeChoicePlan(a,withRaw(raw.replace("召唤3个『<color=Keyword>骑士</color>』。","选择对手的战场上的1个随从，破坏该随从。"))),null);
 const alias=withRaw(raw+"\n<hr><ev>【进化时】发动与【入场曲】相同的能力。</ev>");
 assert.equal(modeChoicePlan({...a,moveKind:"Evolve"},alias).simple,true);
 assert.equal(modeChoicePlan({...a,moveKind:"SuperEvolve"},alias).simple,true);
 const evo=raw+"\n<hr><ev>【进化时】【模式】选择1个能力发动。\n<ridx=0>（1）抽取2张卡牌。</ridx>\n<ridx=1>（2）回复自己2点能量点。</ridx></ev>";
 assert.equal(modeChoicePlan(a,withRaw(evo)).options[0].text,p.options[0].text);
 assert.equal(modeChoicePlan({...a,moveKind:"Evolve"},withRaw(evo)).options[0].text,"抽取2张卡牌。");
 assert.equal(modeChoicePlan(a,withRaw(raw.replace("选择1个能力","选择2个能力"))).simple,false);
 assert.equal(modeChoicePlan(a,withRaw(raw.replace("选择1个能力发动。","选择1个能力发动。若条件满足，则改为发动所有能力。"))),null);
 assert.equal(modeChoicePlan(a,withRaw(raw.replace("召唤3个『<color=Keyword>骑士</color>』。","【土之秘术_1】"))).simple,true);
});
test("identical polls are skipped but same-sequence changes are not",()=>{
 const g={gameId:"g",seq:4,isYourTurn:false,battle:{a:1}};
 assert.equal(pollSnapshotStatus(g,JSON.parse(JSON.stringify(g))),"unchanged");
 assert.equal(pollSnapshotStatus(g,{...g,isYourTurn:true}),"changed");
 assert.equal(pollSnapshotStatus(g,{...g,seq:3}),"stale");
 assert.equal(pollSnapshotStatus(g,{...g,seq:5}),"changed");
 assert.equal(pollSnapshotStatus(g,{...g,gameId:"new"}),"changed");
});

test("attack glow follows legal target and not evolution state",()=>{
 for(const card of [{type:"follower",isEvolved:true},{type:"follower",isSuperEvolved:true},{type:"follower",keywords:4,playedThisTurn:true}]){
   assert.equal(readiness("board",card,[{moveKind:"Attack"},{moveKind:"AttackLeader"}],true),"ready-blue");
   assert.equal(readiness("board",card,[{moveKind:"Attack"}],true),"ready-yellow");
   assert.equal(readiness("board",card,[{moveKind:"Evolve"}],true),"");
   assert.equal(readiness("board",card,[],true),"");
 }
});

test("only currently actionable friendly amulets receive gold readiness",()=>{
  const amulet={type:"amulet",stackCount:1};
  const actions=[{actionType:"move",moveKind:"Act",index:1}];
  assert.equal(readiness("board",amulet,cardActions(actions,"board",1),true),"ready-gold");
  assert.equal(readiness("board",amulet,cardActions(actions,"board",0),true),"");
  assert.equal(readiness("board",amulet,actions,false),"");
  assert.equal(readiness("enemy",amulet,actions,true),"");
  assert.equal(readiness("board",amulet,[{moveKind:"Evolve"}],true),"");
  assert.equal(readiness("board",amulet,[],true),"");
  assert.equal(readiness("board",{type:"follower"},[{moveKind:"AttackLeader"}],true),"ready-blue");
  assert.equal(readiness("board",{type:"follower"},[{moveKind:"Attack"}],true),"ready-yellow");
});

test("Ward does not turn leader-capable followers yellow; actual targets stay restricted",()=>{
 const ward=[{type:"follower",keywords:1}];
 const attack={actionType:"move",moveKind:"Attack",index:0,target:0};
 const follower={type:"follower",playedThisTurn:false};
 assert.equal(readiness("board",follower,[attack],true,ward),"ready-blue");
 assert.equal(readiness("board",{...follower,playedThisTurn:true,keywords:2},[attack],true,ward),"ready-blue");
 assert.equal(readiness("board",{...follower,playedThisTurn:true,kwMod:"Storm"},[attack],true,ward),"ready-blue");
 assert.equal(readiness("board",{...follower,playedThisTurn:true,keywords:4},[attack],true,ward),"ready-yellow");
 assert.equal(readiness("board",{...follower,playedThisTurn:true,isEvolved:true},[attack],true,ward),"ready-yellow");
 assert.equal(readiness("board",follower,[],true,ward),"");
 assert.equal(readiness("board",follower,[attack],true,[]),"ready-yellow");
 assert.equal(readiness("board",follower,[attack],false,ward),"");
 assert.equal(readiness("board",{type:"follower"},[attack],true,ward),"ready-yellow");
 assert.equal(dragAttackAction([attack],[follower],ward,0,"leader",null),null);
});

test("public replay Japanese keyword strings preserve actual effective abilities",()=>{
 const labels=keywords=>cardEffects({keywords}).map(e=>e.label);
 assert.deepEqual(labels("ドレイン"),["虹吸"]);
 assert.deepEqual(labels("守護 突進 必殺"),["守护","突进","毁灭"]);
 assert.deepEqual(labels("疾走 突進 守護無視"),["疾驰","突进","无视守护"]);
 assert.deepEqual(labels("疾走 場を離れるとき消滅"),["疾驰","离场时消失"]);
 assert.deepEqual(labels("オーラ　バリア 威圧 潜伏"),["灵气","屏障","威慑","潜行"]);
 assert.deepEqual(labels("Ignore Ward"),["无视守护"]);
 assert.deepEqual(labels(""),[]);
});
test("unused newly entered Rush retains yellow glow without an enemy follower",()=>{
 const c={type:"follower",attack:4,playedThisTurn:true,keywords:4,attacksThisTurn:0,used:false};
 for(const enemy of [[],[{type:"amulet"}]]){
  assert.equal(readiness("board",c,[],true,enemy),"ready-yellow");
  assert.equal(readiness("board",{...c,isEvolved:true},[],true,enemy),"ready-yellow");
  assert.equal(readiness("board",{...c,keywords:0,isEvolved:true},[],true,enemy),"ready-yellow");
  assert.equal(readiness("board",{...c,used:true},[],true,enemy),"");
  assert.equal(readiness("board",{...c,attacksThisTurn:1},[],true,enemy),"");
  assert.equal(readiness("board",{...c,cantAttack:true},[],true,enemy),"");
  assert.equal(readiness("board",{...c,playedThisTurn:false},[],true,enemy),"");
  assert.equal(readiness("board",c,[],false,enemy),"");
  assert.equal(dragAttackAction([],[c],enemy,0,"leader",null),null);
 }
 assert.equal(readiness("board",c,[],true,[{type:"follower"}]),"");
});

test("attack prohibition is not confused with false strings or empty-field Rush",()=>{
 const c={type:"follower",attack:4,playedThisTurn:true,keywords:4,attacksThisTurn:0,used:false};
 assert.equal(readiness("board",{...c,cantAttack:true},[],true,[]),"");
 assert.equal(readiness("board",{...c,kwMod:"CannotAttack"},[],true,[]),"");
 assert.equal(readiness("board",{...c,cantAttack:"false"},[],true,[]),"ready-yellow");
 assert.ok(!cardEffects({...c,cantAttack:"0"}).some(x=>x.label==="无法攻击"));
});

test("official resign navigation targets the opponent row without any credentials",async()=>{
 const {arenaResignUrl}=await import("./public/core.js");
 assert.equal(arenaResignUrl("tori_royal_13","梦初雪"),"https://sv-ai-arena.dev/my#:~:text=vs%20tori_royal_13%20%C2%B7");
 assert.equal(arenaResignUrl("WB-Lab-Rabbit-v0",""),"https://sv-ai-arena.dev/my#:~:text=vs%20WB%2DLab%2DRabbit%2Dv0%20%C2%B7");
 assert.equal(arenaResignUrl("","梦初雪"),"https://sv-ai-arena.dev/my#:~:text="+encodeURIComponent("梦初雪"));
 assert.equal(arenaResignUrl(null,null),"https://sv-ai-arena.dev/my");
});

test("resign text fragment matches the invariant link in each supported locale",async()=>{
 const {arenaResignUrl}=await import("./public/core.js");
 const needle=decodeURIComponent(arenaResignUrl("tori_royal_13","").split("text=")[1]);
 for(const row of ["vs tori_royal_13 · 上午2:26:37 投降","vs tori_royal_13 · 2:26:37 降参","vs tori_royal_13 · 2:26:37 AM Resign"])assert.ok(row.includes(needle));
});

test("11043310 real four-choose-two choices are a single combination ordinal",async()=>{
 const {modeCombinationOrdinal,modeCombinations}=await import("./public/core.js");
 const raw="【<color=Keyword>模式</color>】选择2个能力发动。\n<ridx=0>（1）召唤1个『<color=Keyword>好奇的老鼠</color>』。</ridx>\n<ridx=1>（2）使自己的战场上的从左起的2个随从+1/+0。</ridx>\n<ridx=2>（3）将3张『<color=Keyword>神域的物证</color>』加入手牌。</ridx>\n<ridx=3>（4）对对手的战场上的随机1个随从造成4点伤害。</ridx>";
 const card=["俯瞰的目光",3,0,0,"",null,null,"","俯瞰の眼差し",{skillText:raw}];
 const a={actionType:"move",moveKind:"Play",index:0,cardId:11043310,target:null,targetCardId:null,choices:[0,1,2,3,4,5]};
 const plan=modeChoicePlan(a,card);
 assert.equal(plan.count,2);
 assert.equal(plan.options.length,4);
 assert.deepEqual(plan.combinations,[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]);
 assert.equal(modeCombinationOrdinal(plan,[2,0]),1);
 assert.equal(modeCombinationOrdinal(plan,[0,3]),2);
 assert.equal(modeCombinationOrdinal(plan,[0,0]),null);
 assert.equal(modeCombinationOrdinal(plan,[0]),null);
 assert.equal(modeCombinationOrdinal(plan,[0,4]),null);
 assert.deepEqual(payload(19,a,[modeCombinationOrdinal(plan,[0,3])]),{expectedSeq:19,actionType:"move",moveKind:"Play",index:0,cardId:11043310,target:null,targetCardId:null,choices:[2]});
 assert.equal(modeChoicePlan({...a,choices:[0,1,2,3,4]},card),null);
 assert.equal(modeChoicePlan(a,[...card.slice(0,9),{skillText:raw.replace("对对手的战场上的随机1个随从造成4点伤害。","选择对手的1个随从。")}]),null);
 assert.equal(modeCombinations(5,3).length,10);
});

test("sequential discard and destroy uses relative indices and skips auto stages",async()=>{
 const {sequentialChoicePlan,choiceStagePayload}=await import("./public/core.js");
 const card=["赤流",1,0,0,"选择自己的1张手牌，舍弃该手牌。选择对手的战场上的1个随从，破坏该随从。"];
 const a={actionType:"move",moveKind:"Play",index:1,cardId:10642310,choices:[0,1]};
 const hand=id=>({card:{cardId:id}}),f=id=>({type:"follower",keywords:0,card:{cardId:id}});
 const me={hand:[hand(1),hand(10642310),hand(2)]},other={board:[{type:"amulet"},f(3),f(4),f(5)]};
 let plan=sequentialChoicePlan(a,card,me,other);
 assert.deepEqual(plan.stages[0].targets.map(t=>t.index),[0,2]);
 assert.deepEqual(plan.stages[1].targets.map(t=>t.index),[1,2,3]);
 assert.equal(choiceStagePayload(plan.stages,[2]),null);
 assert.deepEqual(choiceStagePayload(plan.stages,[2,3]),[1,2]);
 plan=sequentialChoicePlan({...a,choices:[0,1,2]},card,{hand:me.hand.slice(0,2)},other);
 assert.deepEqual(choiceStagePayload(plan.stages,[undefined,3]),[2]);
 plan=sequentialChoicePlan(a,card,me,{board:[f(3)]});
 assert.deepEqual(choiceStagePayload(plan.stages,[2]),[1]);
 plan=sequentialChoicePlan({...a,choices:[0]},card,{hand:me.hand.slice(0,2)},{board:[f(3)]});
 assert.deepEqual(choiceStagePayload(plan.stages,[]),[]);
 assert.equal(sequentialChoicePlan(a,card,me,{board:[{...f(3),keywords:128}]}),null);
 assert.equal(sequentialChoicePlan({...a,choices:[0,1,2]},card,me,other),null);
 assert.equal(sequentialChoicePlan(a,[...card.slice(0,4),card[4].replace("舍弃该手牌。","抽取1张卡牌。")],me,other),null);
 const single=["普通舍弃",1,0,0,"选择自己的1张手牌，舍弃该手牌。抽取2张卡牌。"];
 assert.deepEqual(choiceStagePayload(sequentialChoicePlan(a,single,me,other).stages,[2]),[1]);
});

test("discard targets include spell-only and repeated hand selection with shrinking candidate indices",async()=>{
 const {sequentialChoicePlan,choiceStagePayload,choiceStageView}=await import("./public/core.js");
 const hand=id=>({card:{cardId:id}}),ids=[10521310,10641310,10644110,10942310,10531310,10641110,10642110,10844120];
 const me={hand:ids.map(hand)},other={board:[]};
 const restricted=["丽金花的挥霍",2,0,0,"选择自己的手牌中的1张法术，舍弃该手牌。发动2次「对对手的战场上的随机1个随从造成3点伤害」。"];
 const catalogue=Object.fromEntries(ids.map(id=>[id,["x",2, String(id)[5]==="1"?1:0,String(id)[5]==="1"?1:0]]));
 const a={actionType:"move",moveKind:"Play",index:0,choices:[0,1,2]};
 const p=sequentialChoicePlan(a,restricted,me,other,catalogue);
 assert.deepEqual(p.stages[0].targets.map(t=>t.index),[1,3,4]);
 assert.deepEqual(choiceStagePayload(p.stages,[3]),[1]);
 const multi=["颚口之别",3,0,0,"选择自己的2张手牌，舍弃这些手牌。对对手的战场上的随机1个随从和对手的主战者造成3点伤害。"];
 const move={...a,index:3,choices:[0,1,2,3,4,5,6]};
 const plan=sequentialChoicePlan(move,multi,me,other);
 assert.equal(plan.stages.length,2);
 assert.equal(choiceStagePayload(plan.stages,[1]),null);
 assert.deepEqual(choiceStageView(plan.stages,[1])[1].targets.map(t=>t.index),[0,2,4,5,6,7]);
 assert.deepEqual(choiceStagePayload(plan.stages,[1,5]),[1,3]);
 assert.equal(choiceStagePayload(plan.stages,[1,1]),null);
 const packed=sequentialChoicePlan({...move,choices:Array.from({length:21},(_,i)=>i)},multi,me,other);
 assert.deepEqual(choiceStagePayload(packed.stages,[2,0],packed.combinations),[1]);
 const ambiguous=sequentialChoicePlan({...move,index:0,choices:[0,1,2]},multi,{hand:me.hand.slice(0,4)},other);
 assert.equal(ambiguous,null);
 const fan=["乙姬的宝扇",1,0,0,"费用3【启动】召唤1个『乙姬近卫队』。选择自己的1张手牌，舍弃该手牌。"];
 assert.equal(sequentialChoicePlan({...a,moveKind:"Act",choices:[0,1,2,3,4,5,6,7]},fan,me,other).stages[0].targets.length,8);
});

test("10844120 captured state: eight remaining cards, seven first ordinals for two discards",async()=>{
 const {sequentialChoicePlan,choiceStageView,choiceStagePayload}=await import("./public/core.js");
 const ids=[10744110,90001210,90001210,11044110,11044110,10943110,10504110,10504110,10844120];
 const me={hand:ids.map(cardId=>({card:{cardId,form:"base"}}))};
 const card=["金银绚烂·璐米欧儿&雅尔贞特",8,6,6,"【入场曲】选择自己的2张手牌，舍弃这些手牌。对对手的战场上的所有随从和对手的主战者造成4点伤害。\n【超进化时】抽取3张卡牌。"];
 const a={actionType:"move",moveKind:"Play",index:8,cardId:10844120,choices:[0,1,2,3,4,5,6]};
 const p=sequentialChoicePlan(a,card,me,{board:[]});
 assert.equal(p.encoding,"ascending-suffix");
 assert.deepEqual(choiceStageView(p.stages,[])[0].targets.map(t=>t.index),[0,1,2,3,4,5,6]);
 assert.deepEqual(choiceStageView(p.stages,[1])[1].targets.map(t=>t.index),[2,3,4,5,6,7]);
 assert.deepEqual(choiceStagePayload(p.stages,[1,2]),[1,0]);
 assert.deepEqual(choiceStagePayload(p.stages,[0,7]),[0,6]);
 assert.deepEqual(choiceStagePayload(p.stages,[6]),[6]);
 assert.equal(choiceStagePayload(p.stages,[1,0]),null);
 assert.equal(choiceStagePayload(p.stages,[]),null);
 assert.equal(choiceStagePayload(p.stages,[1]),null);
});

test("full-hand draw identifies only own deck-difference candidates, not opponent or stale state",async()=>{
 const {overflowDrawEvidence}=await import("./public/core.js");
 const card=id=>({card:{cardId:id,form:"base"}});
 const hand=Array.from({length:9},(_,i)=>card(i+1));
 const before={gameId:"g",seq:20,yourSeat:0,isYourTurn:false,phase:"playing",battle:{first:{hand,handCount:9,deck:[card(99),card(99),card(88)],deckCount:3,board:[]},second:{}}};
 const after={...before,seq:21,isYourTurn:true,battle:{...before.battle,first:{...before.battle.first,deck:[card(99),card(88)],deckCount:2}}};
 assert.deepEqual(overflowDrawEvidence(before,after),[{kind:"overflowCard",zone:"hand",id:"99",count:1,seq:21,inferred:true}]);
 assert.deepEqual(overflowDrawEvidence(after,after),[]);
 assert.deepEqual(overflowDrawEvidence(before,{...after,gameId:"other"}),[]);
 assert.deepEqual(overflowDrawEvidence(before,{...after,battle:{...after.battle,first:{...after.battle.first,deck:null}}}),[]);
 const changed={...after,battle:{...after.battle,first:{...after.battle.first,hand:[...hand.slice(0,8),card(99)]}}};
 assert.deepEqual(overflowDrawEvidence(before,changed),[]);
});

test("leader resources are class-specific, preserve zero and never aggregate spellboost",async()=>{
 const {leaderResourcePlan}=await import("./public/core.js");
 assert.deepEqual(leaderResourcePlan({initialDeck:[{cardId:11011110},{cardId:10001110}],combo:0,rally:4}),{key:"combo",label:"连击",value:0});
 assert.deepEqual(leaderResourcePlan({initialDeck:[{cardId:11021110}],combo:2,rally:15}),{key:"rally",label:"协作",value:15});
 assert.equal(leaderResourcePlan({initialDeck:[{cardId:11031110}],hand:[{boosts:5}],combo:2,rally:4}),null);
 assert.equal(leaderResourcePlan({combo:3,rally:4}),null);
 assert.deepEqual(leaderResourcePlan({combo:null},{deckClass:"forestcraft"}),{key:"combo",label:"连击",value:null});
 assert.deepEqual(leaderResourcePlan({rally:7},{deckClass:"swordcraft"}),{key:"rally",label:"协作",value:7});
});

test("simultaneous discard allows same card ID in different slots and reverse click order",async()=>{
 const {sequentialChoicePlan,discardSelectionPayload}=await import("./public/core.js");
 const ids=[10943110,10642310,10642310,10504110,11043310,10844120];
 const me={hand:ids.map(cardId=>({card:{cardId}}))};
 const card=["双子",8,6,6,"【入场曲】选择自己的2张手牌，舍弃这些手牌。对对手的战场上的所有随从和对手的主战者造成4点伤害。"];
 const a={actionType:"move",moveKind:"Play",index:5,cardId:10844120,choices:[0,1,2,3]};
 const plan=sequentialChoicePlan(a,card,me,{board:[]});
 assert.equal(plan.discardSet,true);
 assert.deepEqual(discardSelectionPayload(plan,[2,1]),[1,0]);
 assert.deepEqual(discardSelectionPayload(plan,[1,2]),[1,0]);
 assert.deepEqual(discardSelectionPayload(plan,[4,3]),[3]);
 assert.equal(discardSelectionPayload(plan,[2,2]),null);
 assert.equal(discardSelectionPayload(plan,[1]),null);
 assert.equal(discardSelectionPayload(plan,[1,5]),null);
});

test("alternate play modes use legal action type and keep base fanfare separate",async()=>{
 const {alternateModes,alternatePlayPlan,alternateFormCard,resolveAlternateMode,abilityText,sequentialChoicePlan}=await import("./public/core.js");
 const base=["双子",8,6,6,"【入场曲】选择自己的2张手牌，舍弃这些手牌。对对手的主战者造成4点伤害。","baseHash",null,"",null,{alternateModes:[{kind:"accelerate",cost:3,text:"使自己的能量点最大值+1。"},{kind:"crystallize",cost:1,text:"【吟唱_3】\n【谢幕曲】抽取1张卡牌。",imageHash:"amuletHash"}]}];
 assert.equal(alternateModes(base).length,2);
 assert.equal(alternatePlayPlan(base,[{moveKind:"Play"}],8).length,0);
 assert.equal(alternatePlayPlan(base,[{moveKind:"PlayAsAccelerate"}],7)[0].mode.cost,3);
 assert.equal(alternatePlayPlan(base,[{moveKind:"PlayAsAmulet"}],2)[0].mode.imageHash,"amuletHash");
 assert.equal(abilityText(base),base[4]);
 const form=alternateFormCard(base,resolveAlternateMode(base,"crystallize"));
 assert.equal(form[1],1);assert.equal(form[2],0);assert.equal(form[5],"amuletHash");
 assert.ok(!abilityText(form).includes("舍弃"));
 assert.equal(alternatePlayPlan([], [{moveKind:"PlayAsAccelerate"}])[0].mode,null);
 const me={hand:[1,2,3,4,5].map(cardId=>({card:{cardId}}))};
 assert.ok(sequentialChoicePlan({actionType:"move",moveKind:"Play",index:0,choices:[0,1,2]},base,me,{board:[]}));
});

test("alternate cost preview follows affordability even with no legal move",async()=>{
 const {alternatePreviewPlan}=await import("./public/core.js");
 const mode={kind:"accelerate",cost:3,text:"使自己的能量点最大值+1。"};
 const card=["双子",8,6,6,"","base",null,"",null,{alternateModes:[mode]}];
 const hand={card:{cardId:10844120,form:"base"},costModifier:0,tempCostDelta:0};
 for(const pp of [0,1,2,3,7])assert.deepEqual(alternatePreviewPlan(card,hand,[],pp),{mode,legal:false});
 assert.deepEqual(alternatePreviewPlan(card,hand,[{moveKind:"PlayAsAccelerate"}],3),{mode,legal:true});
 assert.equal(alternatePreviewPlan(card,hand,[{moveKind:"Play"}],8),null);
 assert.equal(alternatePreviewPlan(card,hand,[],8),null);
 assert.equal(alternatePreviewPlan(card,{...hand,costModifier:-5},[],3),null);
 assert.equal(alternatePreviewPlan(card,hand,[],null),null);
 const crystallize={kind:"crystallize",cost:2,text:"【吟唱_3】"};
 const amulet=["结晶测试",7,4,4,"","base",null,"",null,{alternateModes:[crystallize]}];
 assert.deepEqual(alternatePreviewPlan(amulet,hand,[],1),{mode:crystallize,legal:false});
});

test("modal lifetimes distinguish passive panels, action indexes and game confirmations",async()=>{
 const {battlePanelExpires,passiveBattleCommand}=await import("./public/core.js");
 const before={gameId:"g",seq:1,isYourTurn:true,status:"playing"},next={...before,seq:2,isYourTurn:false};
 for(const scope of [undefined,"passive"])assert.equal(battlePanelExpires(scope,before,next),false);
 assert.equal(battlePanelExpires("action",before,next),true);
 assert.equal(battlePanelExpires("action",before,{...before,isYourTurn:false}),true);
 assert.equal(battlePanelExpires("game",before,next),false);
 assert.equal(battlePanelExpires("game",next,{...next,status:"finished"}),true);
 assert.equal(battlePanelExpires("passive",next,{...next,status:"finished"}),false);
 assert.equal(battlePanelExpires("passive",before,{...next,gameId:"other"}),true);
 assert.equal(battlePanelExpires("action",before,{...before,seq:"1"}),false);
 for(const cmd of ["menu","battle-settings","presentation-diagnostics","history","close","state-info","hand-info","resign"])assert.ok(passiveBattleCommand(cmd));
 for(const cmd of ["card","act","end","submit","confirm-battle","drag-play","drag-attack"])assert.equal(passiveBattleCommand(cmd),false);
});

test("NetEase in-game QR screenshots import both full 40-card decks",()=>{
 const prefix="https://sv.163.com/?codehttps://ma68sv2.game.163.com/index.phpchs/deck/detail/?hash=";
 const wizard="1.3.eBpU.eBpU.eBpU.cfTu.cfTu.fKNE.fink.fink.fink.fDXk.fDXk.fDXk.fikc.fikc.fikc.fKpM.fKpM.fKpM.fj1M.fj1M.fj1M.fi-E.fi-E.fi-E.g5CE.g5CE.g5CE.fjDs.fjDs.fjDs.fjG-.fjG-.fjG-.erJk.fjTU.fjTU.fjTU.e4Uk.e4Uk.e4Uk";
 const royal="1.2.cEZs.cEZs.cEZs.cEpU.cEpU.cEpU.evi-.evi-.evi-.evTW.evTW.evTW.ewCE.ewCE.ewCE.fIAc.fIAc.fIAc.evj8.evj8.evj8.evyc.evyc.evyc.fIck.fIck.fIck.erJk.ewCO.ewCO.ewCO.cEaA.cEaA.fIcu.fIcu.fIcu.e9NE.e9NE.e9NE.fh1O";
 for(const hash of [wizard,royal]){
  const ids=decodeDeck(prefix+hash);
  assert.equal(ids.length,40);
  assert.deepEqual(ids,decodeDeck(hash));
 }
 assert.equal(decodeDeck(prefix+wizard)[0],10534110);
 assert.equal(decodeDeck(prefix+royal)[0],10021110);
 assert.throws(()=>decodeDeck(prefix+"1.3.eBpU"));
});

test("spellboost variable definitions preserve direct enemy targeting",()=>{
 const card=["暴风破",1,0,0,"X起始为2。\n【魔力增幅时】使本卡牌的X+1。\n选择对手的战场上的1个随从，对其造成X点伤害。"];
 const a={actionType:"move",moveKind:"Play",index:0,choices:[0,1,2,3]};
 const other={board:[{type:"follower"},{type:"amulet"},{type:"follower"},{type:"follower"},{type:"follower"}]};
 const plan=directChoicePlan(a,card,{},other);
 assert.deepEqual(plan,{zone:"enemy",targets:[{index:0,ordinal:0},{index:2,ordinal:1},{index:3,ordinal:2},{index:4,ordinal:3}],explicit:false});
 assert.deepEqual(payload(7,a,[plan.targets[2].ordinal]).choices,[2]);
 assert.equal(directChoicePlan({...a,choices:[0,1]},card,{},other),null);
 assert.equal(directChoicePlan(a,[...card.slice(0,4),"抽取1张卡牌。\n"+card[4]],{},other),null);
 assert.equal(directChoicePlan(a,[...card.slice(0,4),card[4]+"\n选择自己的1张手牌，舍弃该手牌。"],{},other),null);
});
