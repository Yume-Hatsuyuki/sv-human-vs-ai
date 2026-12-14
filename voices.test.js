import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {confirmedVoiceEvent,transitionVoiceEvents,resolveCardVoice,CardVoicePlayer,voiceSpectateInfo} from "./public/voices.js";
const baseUrl="https://sva.hypd.asia/data/audio/jpn/";
const card=(id,ev=false)=>({card:{cardId:id},type:"follower",isEvolved:ev});
const p=(board=[],hand=[],destroyedFollowers=[])=>({board,hand,destroyedFollowers});
const state=(seq,first,second)=>({gameId:"test",seq,yourSeat:0,phase:"playing",battle:{first,second}});
const cat={1:["测试角色",1,1,1],2:["同伴",1,1,1],3:["敌人",1,1,1]};
const a=state(1,p([card(1,true)],[card(2)]),p([card(3)]));
const b=state(2,p([card(1,true)],[]),p([] ,[],[{cardId:3}]));
const index={schema:1,language:"jpn",baseUrl,cards:{1:{base:{play:["1/play.mp3"],attack:["1/attack.mp3"],evo_attack:["1/evo_attack.mp3"],destroy:["1/destroy.mp3"],play_pair_2:["1/play_pair_2.mp3",{kind:"pair",self:true,partners:["2"],excluded:[],groups:[]}]}}}};
test("source index covers exactly 982 cards and 5537 Japanese entries",async()=>{
 const j=JSON.parse(await readFile(new URL("./public/voices.json",import.meta.url),"utf8"));
 assert.equal(Object.keys(j.cards).length,982);
 assert.equal(Object.values(j.cards).flatMap(v=>Object.values(v).flatMap(s=>Object.values(s))).length,5537);
 assert.equal(resolveCardVoice(j,{id:"10001110",slot:"play"}).url,baseUrl+"10001110/play.mp3");
});
test("confirmed moves use previous hand and board; no fake activation or fusion",()=>{
 const ev=confirmedVoiceEvent(a,{actionType:"move",moveKind:"Attack",index:0});
 assert.equal(ev.id,"1");assert.equal(ev.evolved,true);
 assert.equal(confirmedVoiceEvent(a,{actionType:"move",moveKind:"PlayEnhanced",index:0}).slot,"play_enhance");
 assert.equal(confirmedVoiceEvent(a,{actionType:"move",moveKind:"Fuse",index:0}),null);
});
test("evolved attack resolves a dedicated clip; missing evolved destroy falls back",()=>{
 assert.equal(resolveCardVoice(index,{id:1,slot:"attack",evolved:true}).slot,"evo_attack");
 assert.equal(resolveCardVoice(index,{id:1,slot:"destroy",evolved:true}).slot,"destroy");
 assert.equal(resolveCardVoice(index,{id:1,slot:"act"}),null);
 assert.equal(resolveCardVoice(index,{id:1,slot:"play",variant:"skin2"}),null);
});
test("link triggers need all known partners, correct side and unambiguous priority",()=>{
 const ev={id:1,slot:"play",context:{own:["2"],enemy:[]}};
 assert.equal(resolveCardVoice(index,ev).slot,"play_pair_2");
 assert.equal(resolveCardVoice(index,{...ev,context:{own:[],enemy:["2"]}}).slot,"play");
 const copy=structuredClone(index);
 copy.cards[1].base.play_pair_3=["1/play_pair_3.mp3",{kind:"pair",self:false,partners:["3"],excluded:[],groups:[]}];
 assert.equal(resolveCardVoice(copy,{...ev,context:{own:["2"],enemy:["3"]}}).slot,"play");
 copy.cards[1].base.play_pair_2[1].excluded=[{card:"2",style:"22"}];
 assert.equal(resolveCardVoice(copy,ev).slot,"play");
});
test("confirmed move and destruction delta are independent; duplicate log is not played",()=>{
 const logs=[{seq:2,seat:0,description:"测试角色で敵人に攻撃",cardId:1},{seq:2,seat:1,description:"敵人が破壊された",cardId:3}];
 const out=transitionVoiceEvents(a,b,{actionType:"move",moveKind:"Attack",index:0},logs,cat);
 assert.deepEqual(out.map(e=>[e.id,e.slot,e.evolved]),[["1","attack",true],["3","destroy",false]]);
 assert.deepEqual(transitionVoiceEvents(b,b,null,logs,cat),[]);
 assert.deepEqual(transitionVoiceEvents(null,b,null,logs,cat),[]);
});
test("explicit opponent play and evolution logs, no old events or vague attack power",()=>{
 const logs=[{seq:1,seat:1,description:"敵人をプレイ",cardId:3},{seq:2,seat:1,description:"敵人を超進化",cardId:3},{seq:2,seat:1,description:"攻击力+1",cardId:3}];
 assert.deepEqual(transitionVoiceEvents(a,state(2,p(),p([card(3,true)])),null,logs,cat).map(e=>e.slot),["super_evolve"]);
});
test("no third-party audio until enabled; queued clips each start once",async()=>{
 const made=[];let loads=0;
 const vp=new CardVoicePlayer({spacing:10,loadIndex:async()=>{loads++;return index;},makeAudio:()=>{const a={pause(){},removeAttribute(){},load(){},play(){made.push(this.src);queueMicrotask(()=>this.onended?.());return Promise.resolve();}};return a;}});
 vp.enqueue([{id:1,slot:"attack"}]);assert.equal(loads,0);
 vp.setEnabled(true);vp.enqueue([{id:1,slot:"attack"},{id:1,slot:"play"}]);
 for(let i=0;i<100&&(vp.running||vp.active.size);i++)await new Promise(r=>setTimeout(r,10));
 assert.deepEqual(made,[baseUrl+"1/attack.mp3",baseUrl+"1/play.mp3"]);assert.equal(loads,1);
 vp.setEnabled(false);vp.enqueue([{id:1,slot:"attack"}]);assert.equal(made.length,2);
});
test("blocked autoplay stops queue without retries",async()=>{
 const status=[];let plays=0;
 const vp=new CardVoicePlayer({spacing:10,loadIndex:async()=>index,status:s=>status.push(s),makeAudio:()=>({pause(){},removeAttribute(){},load(){},play(){plays++;return Promise.reject(Object.assign(Error("blocked"),{name:"NotAllowedError"}));}})});
 vp.setEnabled(true);vp.enqueue([{id:1,slot:"attack"},{id:1,slot:"play"}]);
 for(let i=0;i<100&&(vp.running||vp.active.size);i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(plays,1);assert.match(status.at(-1),/浏览器阻止/);
});

test("CSP permits HTTPS media and images without relaxing executable or API resources",async()=>{
 const html=await readFile(new URL("./public/index.html",import.meta.url),"utf8");
 const policy=html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1];
 assert.ok(policy);
 const directives=Object.fromEntries(policy.split(";").map(s=>s.trim().split(/\s+/)).filter(a=>a[0]).map(([key,...values])=>[key,values]));
 for(const type of ["img-src","media-src"])assert.deepEqual(directives[type],["'self'","https:"]);
 for(const type of ["default-src","script-src","style-src"])assert.deepEqual(directives[type],["'self'"]);
 for(const type of ["frame-src","object-src","base-uri","form-action"])assert.deepEqual(directives[type],["'none'"]);
 assert.deepEqual(directives["connect-src"],["'self'","http://127.0.0.1:37961"]);
});

test("played follower is not repeated, but its spawned copies get individual entrance voices",()=>{
 const before=state(1,p([],[card(1)]),p());
 const after=state(2,p([card(1),card(2),card(2)]),p());
 const events=transitionVoiceEvents(before,after,{actionType:"move",moveKind:"Play",index:0},[],cat);
 assert.deepEqual(events.map(e=>[e.id,e.slot,e.entry||null]),[["1","play",null],["2","play","summon"],["2","play","summon"]]);
 assert.equal(resolveCardVoice(index,{...events[1],id:1}).slot,"play");
});
test("own explicit summon log survives deduplication against acknowledged play and board delta",()=>{
 const before=state(1,p([],[card(1)]),p());
 const after=state(2,p([card(1),card(2)]),p());
 const logs=[{seq:2,seat:0,description:"测试角色をプレイ",cardId:1},{seq:2,seat:0,description:"同伴を召喚",cardId:2}];
 const events=transitionVoiceEvents(before,after,{actionType:"move",moveKind:"Play",index:0},logs,cat);
 assert.deepEqual(events.map(e=>[e.id,e.entry||null]),[["1",null],["2","summon"]]);
 assert.equal(events[1].inferred,undefined);
});
test("enemy summon, intermediate frame and unchanged copies do not rely on hand visibility",()=>{
 const before=state(1,p([card(1)]),p());
 const mid=state(2,p([card(1)]),p([card(2)]));
 const after=state(3,p([card(1,true)]),p());
 const steps=[{seq:2,after:mid,exact:true},{seq:3,after,exact:true}];
 const events=transitionVoiceEvents(before,after,null,[],cat,steps);
 assert.deepEqual(events.map(e=>[e.id,e.seat,e.seq,e.entry]),[["2",1,2,"summon"]]);
});
test("explicit transform is not inferred as summon; shifts and evolution are silent",()=>{
 const before=state(1,p([card(1),card(2)]),p());
 const moved=state(2,p([card(2),card(1,true)]),p());
 assert.deepEqual(transitionVoiceEvents(before,moved,null,[],cat),[]);
 const changed=state(2,p([card(3),card(2)]),p());
 assert.deepEqual(transitionVoiceEvents(before,changed,null,[{seq:2,seat:0,description:"测试角色が変身"}],cat),[]);
});
test("summon explicitly logged then removed still receives voice; spell play is not a summon",()=>{
 const before=state(1,p([],[card(1)]),p());
 const after=state(2,p(),p());
 const events=transitionVoiceEvents(before,after,{actionType:"move",moveKind:"Play",index:0},[{seq:2,seat:0,description:"同伴を召喚",cardId:2}],cat);
 assert.deepEqual(events.map(e=>[e.id,e.entry||null]),[["1",null],["2","summon"]]);
});

test("main and three tokens start before any earlier voice finishes; repeated token URL uses separate channels",async()=>{
 const clips=[],starts=[],local=structuredClone(index);
 local.cards[2]={base:{play:["2/play.mp3"]}};
 const vp=new CardVoicePlayer({spacing:10,loadIndex:async()=>local,makeAudio:()=>{
  const audio={pause(){this.paused=true;},removeAttribute(){},load(){},play(){starts.push(this.src);return Promise.resolve();}};
  clips.push(audio);return audio;
 }});
 try{
  const before=state(1,p([],[card(1)]),p()),after=state(2,p([card(1),card(2),card(2),card(2)]),p());
  vp.setEnabled(true);vp.enqueue(transitionVoiceEvents(before,after,{actionType:"move",moveKind:"Play",index:0},[],cat));
  for(let i=0;i<100&&starts.length<4;i++)await new Promise(r=>setTimeout(r,10));
  assert.deepEqual(starts,[baseUrl+"1/play.mp3",baseUrl+"2/play.mp3",baseUrl+"2/play.mp3",baseUrl+"2/play.mp3"]);
  assert.equal(vp.active.size,4);
  assert.ok(clips.every(c=>!c.paused));
  vp.setVolume(.8);assert.ok(clips.every(c=>Math.abs(c.volume-.4)<.001));
  clips[0].onended();assert.equal(vp.active.size,3);
  assert.ok(Math.abs(clips[1].volume-.8/Math.sqrt(3))<.001);
 }finally{vp.reset();}
 assert.equal(vp.active.size,0);assert.ok(clips.every(c=>c.paused));
});
test("voice cap retires oldest channel and reset cancels pending playback",async()=>{
 const clips=[];
 const vp=new CardVoicePlayer({spacing:15,maxChannels:2,loadIndex:async()=>index,makeAudio:()=>{
  const audio={pause(){this.paused=true;},removeAttribute(){},load(){},play(){return Promise.resolve();}};
  clips.push(audio);return audio;
 }});
 try{
  vp.setEnabled(true);vp.enqueue(Array.from({length:5},()=>({id:1,slot:"play"})));
  for(let i=0;i<100&&clips.length<3;i++)await new Promise(r=>setTimeout(r,2));
  assert.equal(clips.length>=3,true);assert.equal(vp.active.size,2);assert.equal(clips[0].paused,true);
  vp.setEnabled(false);const count=clips.length;
  await new Promise(r=>setTimeout(r,100));
  assert.equal(clips.length,count);assert.equal(vp.active.size,0);
 }finally{vp.reset();}
});

test("actual 10854120 effect asset resolves from an explicit activation event",async()=>{
 const j=JSON.parse(await readFile(new URL("./public/voices.json",import.meta.url),"utf8"));
 const before=state(1,p([card(10854120,true)]),p([card(3)]));
 const after=state(2,p([card(10854120,true)]),p([card(3)]));
 const ev=transitionVoiceEvents(before,after,null,[{seq:2,seat:0,eventType:"EffectTriggered",sourceCardId:10854120,cardId:3,description:"効果が発動"}],cat);
 assert.equal(ev.length,1);assert.equal(ev[0].slot,"skill");assert.equal(ev[0].id,"10854120");
 assert.equal(resolveCardVoice(j,ev[0]).url,baseUrl+"10854120/skill.mp3");
 assert.equal(resolveCardVoice(j,{id:"10854120",slot:"act"}).url,baseUrl+"10854120/skill.mp3");
 assert.deepEqual(transitionVoiceEvents(before,after,null,[{seq:2,seat:0,cardId:10854120,description:"攻撃力+1"}],cat),[]);
});
test("explicit effect supersedes same-card activation fallback",()=>{
 const events=transitionVoiceEvents(a,b,{actionType:"move",moveKind:"Act",index:0},[{seq:2,seat:0,cardId:1,description:"测试角色の効果が発動"}],cat);
 assert.deepEqual(events.filter(e=>e.id==="1").map(e=>e.slot),["skill"]);
});
test("specific act and evolved skill slots are preferred",()=>{
 const j=structuredClone(index);
 j.cards[1].base.skill=["1/skill.mp3"];j.cards[1].base.evo_skill=["1/evo_skill.mp3"];j.cards[1].base.act=["1/act.mp3"];
 assert.equal(resolveCardVoice(j,{id:1,slot:"act"}).slot,"act");
 assert.equal(resolveCardVoice(j,{id:1,slot:"skill",evolved:true}).slot,"evo_skill");
});

test("live zero-based action log aligns with post-action seq without modifying input",()=>{
 const logs=Array.from({length:38},(_,seq)=>({seq,seat:1,actionType:seq===37?"end_turn":"move"}));
 const info={actionCount:38,current:{seq:38},logs,replayFrames:null};
 const normalized=voiceSpectateInfo(info);
 assert.equal(normalized.logs.at(-1).seq,38);
 assert.equal(info.logs.at(-1).seq,37);
 assert.equal(voiceSpectateInfo({...info,logs:logs.slice(1)}).logs[0].seq,1);
 assert.equal(voiceSpectateInfo({...info,logs:logs.map(l=>({...l,seq:l.seq+1}))}).logs.at(-1).seq,38);
});
test("Ceres confirmed own end turn with observed heal plays the actual skill asset",async()=>{
 const j=JSON.parse(await readFile(new URL("./public/voices.json",import.meta.url),"utf8"));
 const before={...state(37,p(),{...p([card(10854120,true)]),life:13}),yourSeat:1};
 const after={...state(38,p(),{...p([card(10854120,true)]),life:17}),yourSeat:1};
 const events=transitionVoiceEvents(before,after,{actionType:"end_turn"},[],cat);
 assert.equal(events.length,1);
 assert.deepEqual([events[0].id,events[0].seat,events[0].slot,events[0].seq,events[0].settlement],["10854120",1,"skill",38,true]);
 assert.equal(resolveCardVoice(j,events[0]).url,baseUrl+"10854120/skill.mp3");
 const logs=[{seq:38,seat:1,actionType:"end_turn",description:"後攻がターン終了"}];
 assert.equal(transitionVoiceEvents({...before,yourSeat:0},{...after,yourSeat:0},null,logs,cat).length,1);
 assert.deepEqual(transitionVoiceEvents(before,after,null,[{...logs[0],seat:0}],cat),[]);
 assert.deepEqual(transitionVoiceEvents(before,{...after,battle:{...after.battle,second:{...after.battle.second,life:13}}},{actionType:"end_turn"},[],cat),[]);
 assert.deepEqual(transitionVoiceEvents(before,{...after,seq:39},null,[{...logs[0],seq:39}],cat),[]);
 assert.deepEqual(transitionVoiceEvents(before,after,null,[],cat),[]);
 assert.equal(transitionVoiceEvents(before,after,{actionType:"end_turn"},[...logs,{seq:38,seat:1,eventType:"EffectTriggered",sourceCardId:10854120}],cat).filter(e=>e.slot==="skill").length,1);
});

test("reviewed turn-end rules use observed per-card signals, seat and exact boundary",()=>{
 const ending={actionType:"end_turn"};
 const old=state(10,{...p([card(10153110),card(90073120)]),life:10},{...p(),life:18});
 const fresh=state(11,{...p([card(10153110),card(90073120)]),life:12},{...p(),life:15});
 assert.deepEqual(transitionVoiceEvents(old,fresh,ending,[],cat).map(e=>e.id),["10153110","90073120"]);
 assert.deepEqual(transitionVoiceEvents(old,{...fresh,seq:12},ending,[],cat),[]);
 assert.deepEqual(transitionVoiceEvents(old,fresh,null,[{seq:11,seat:1,actionType:"end_turn"}],cat),[]);
 const dup=state(10,{...p([card(10153110),card(10153110)]),life:10},p());
 const dupAfter=state(11,{...p([card(10153110),card(10153110)]),life:12},p());
 assert.deepEqual(transitionVoiceEvents(dup,dupAfter,ending,[],cat),[]);
});
test("evo-only end-turn damage uses the evolved slot and rejects unevolved source",async()=>{
 const j=JSON.parse(await readFile(new URL("./public/voices.json",import.meta.url),"utf8"));
 const target={...card(3),maxDefense:5,damage:0};
 const make=(seq,ev,damage)=>state(seq,p([card(10461120,ev)]),p([{...target,damage}]));
 const ev=transitionVoiceEvents(make(1,true,0),make(2,true,2),{actionType:"end_turn"},[],cat);
 assert.equal(ev.length,1);assert.equal(resolveCardVoice(j,ev[0]).slot,"evo_skill");
 assert.deepEqual(transitionVoiceEvents(make(1,false,0),make(2,false,2),{actionType:"end_turn"},[],cat),[]);
});
test("Japanese Act descriptions resolve as activation",()=>{
 const old=state(1,p(),p([card(3)])),fresh=state(2,p(),p([card(3)]));
 assert.equal(transitionVoiceEvents(old,fresh,null,[{seq:2,seat:1,cardId:3,description:"敵人をアクト"}],cat)[0]?.slot,"act");
});
