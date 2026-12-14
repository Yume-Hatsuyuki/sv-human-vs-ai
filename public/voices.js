import { historyNameIndex,visualLog,effectLogSource } from "./core.js";
const ORIGIN="https://sva.hypd.asia/data/audio/jpn/";
const pathOK=/^[0-9]+\/[a-zA-Z0-9_-]+\.mp3$/;
const cardId=c=>c?.card?.cardId??c?.cardId;
const on=v=>v===true||v===1||v==="1"||v==="true";
const evo=c=>on(c?.isEvolved)||on(c?.isSuperEvolved);
const player=(s,seat)=>seat===0?s?.battle?.first:s?.battle?.second;
const board=(s,seat)=>player(s,seat)?.board;
const moveSlots={Play:"play",PlayEnhanced:"play_enhance",PlayAsAccelerate:"play_accelerate",PlayAsAmulet:"play_crystallize",Attack:"attack",AttackLeader:"attack",Evolve:"evolve",SuperEvolve:"super_evolve",Act:"act"};
function context(s,seat){
 const own=board(s,seat),enemy=board(s,1-seat);
 if(!Array.isArray(own)||!Array.isArray(enemy))return null;
 return {own:own.map(c=>String(cardId(c))),enemy:enemy.map(c=>String(cardId(c)))};
}
function knownUnit(s,seat,id){
 const matches=(board(s,seat)||[]).filter(c=>String(cardId(c))===String(id));
 return matches.length===1?matches[0]:null;
}
export function confirmedVoiceEvent(before,action){
 const slot=moveSlots[action?.moveKind];
 if(action?.actionType!=="move"||!slot||![0,1].includes(Number(before?.yourSeat)))return null;
 const seat=Number(before.yourSeat),p=player(before,seat);
 const source=(slot.startsWith("play")?p?.hand:p?.board)?.[Number(action.index)];
 const id=action.cardId??cardId(source);
 if(id==null)return null;
 return {id:String(id),seat,slot,evolved:evo(source),context:slot==="play"?context(before,seat):null};
}
function logVoiceEvent(l,catalogue,index,before,precise){
 const d=String(l.description??"").trim(),seat=Number(l.seat);
 if(l.seat==null||![0,1].includes(seat))return null;
 let slot,entry=null;
 // Arena's public action descriptions, not card ability text or arbitrary
 // mentions of "attack power". Explicit destruction is handled separately.
 const move=String(l.moveKind??"").toLowerCase();
 const effectSource=effectLogSource(l,catalogue,index);
 if(effectSource!=null)slot="skill";
 else if(move==="superevolve"||/(?:を|が)超進化|超进化(?:$|[ （(。！!])|超進化した/.test(d))slot="super_evolve";
 else if(move==="evolve"||/(?:を|が)進化|进化(?:$|[ （(。！!])|進化した/.test(d))slot="evolve";
 else if(/エンハンスで(?:使用|プレイ)|爆能强化(?:使用|打出|$)/.test(d))slot="play_enhance";
 else if(/アクセラレートで(?:使用|プレイ)|激奏(?:使用|打出|$)/.test(d))slot="play_accelerate";
 else if(/結晶で(?:使用|プレイ)|结晶(?:使用|打出|$)/.test(d))slot="play_crystallize";
 else if(/を召喚|が召喚された|召唤|召喚/.test(d)||String(l.moveKind??"").toLowerCase()==="summon"){slot="play";entry="summon";}
 else if(/をプレイ|を使用|使用(?:$|[ （(。！!])/.test(d))slot="play";
 else if(/に攻撃|を攻撃|攻击(?:主战者|$|[ （(。！!])/.test(d))slot="attack";
 else if(move==="act"||/を(?:起動|アクト)|アクトした|启动(?:$|[ （(。！!])/.test(d))slot="act";
 else if(/(?:が破壊された|が破壊|を破壊|被破坏|破坏(?:$|[。！!]))/.test(d))slot="destroy";
 else return null;
 const v=visualLog(l,catalogue,index);
 // Destruction may mention both the actor and target. Without a single
 // identified card, leave it to the server's cumulative destroyed list.
 if(slot==="destroy"&&v.ids.length!==1)return null;
 // A summon can mention both the source and the new card. Only use a
 // unique named card or an explicitly supplied target, never guess the source.
 const id=slot==="skill"?effectSource:entry==="summon"?(l.targetCardId??(v.ids.length<=1?l.cardId??v.ids[0]:null)):slot==="destroy"?v.ids[0]:l.cardId??v.ids[0];
 if(id==null)return null;
 return {id:String(id),seat,slot,evolved:l.isEvolved!=null||l.isSuperEvolved!=null?evo(l):precise&&evo(knownUnit(before,seat,id)),
  context:slot==="play"&&precise&&!entry?context(before,seat):null,...(entry?{entry}:{}),seq:Number(l.seq)};
}
function destroyedDelta(before,after,seat){
 const a=player(before,seat)?.destroyedFollowers,b=player(after,seat)?.destroyedFollowers;
 if(!Array.isArray(a)||!Array.isArray(b))return null;
 const counts=list=>{const m=new Map();for(const c of list){const id=cardId(c)??(typeof c==="string"||typeof c==="number"?c:null);if(id==null)return null;const k=String(id);m.set(k,(m.get(k)||0)+1);}return m;};
 const old=counts(a),fresh=counts(b);
 if(!old||!fresh||[...old].some(([id,n])=>(fresh.get(id)||0)<n))return null;
 const events=[];
 for(const [id,n] of fresh){
  const amount=n-(old.get(id)||0),units=(board(before,seat)||[]).filter(c=>String(cardId(c))===id);
  const current=(board(after,seat)||[]).filter(c=>String(cardId(c))===id);
  // Only identify the old instance's evolved state when unambiguous.
  const evolved=amount===1&&units.length===1&&current.length===0&&evo(units[0]);
  for(let i=0;i<amount;i++)events.push({id,seat,slot:"destroy",evolved,context:null});
 }
 return events;
}
// Count newly observed instances rather than comparing a card's slot index.
// A shifted or evolved existing card must not get another entrance line.
function entryCounts(state,seat){
 const list=board(state,seat);
 if(!Array.isArray(list))return null;
 const m=new Map();
 for(const c of list){
  const id=cardId(c);
  if(id==null||!["follower","amulet"].includes(c.type))continue;
  const key=String(id);
  m.set(key,(m.get(key)||0)+1);
 }
 return m;
}
function observedEntryVoices(before,after,events,logs,steps){
 const out=[];
 // Exact public frame boundaries recover summons that disappear again
 // before the final packet. In their absence use the net public board delta.
 const boundaries=Array.isArray(steps)&&steps.length?steps.filter(s=>s.exact&&s.after):[{seq:Number(after.seq),after}];
 let previous=before;
 for(const step of boundaries){
  const from=Number(previous.seq),to=Number(step.seq);
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)continue;
  const windowEvents=events.filter(e=>e.seq>from&&e.seq<=to);
  const windowLogs=(Array.isArray(logs)?logs:[]).filter(l=>Number(l.seq)>from&&Number(l.seq)<=to);
  // Do not turn an explicitly logged transform into a summon.
  const transformed=new Set(windowLogs.filter(l=>/変身|変化|变身|变形|變身|變形|transform/i.test(String(l.description??"")+" "+String(l.moveKind??""))).map(l=>l.seat==null?"*":String(l.seat)));
  for(const seat of [0,1]){
   if(transformed.has("*")||transformed.has(String(seat)))continue;
   const old=entryCounts(previous,seat),fresh=entryCounts(step.after,seat);
   if(!old||!fresh)continue;
   const covered=new Map();
   for(const e of windowEvents){
    if(e.seat!==seat||!["play","play_enhance","play_crystallize"].includes(e.slot))continue;
    covered.set(e.id,(covered.get(e.id)||0)+1);
   }
   for(const [id,n] of fresh){
    const count=Math.max(0,n-(old.get(id)||0)-(covered.get(id)||0));
    for(let i=0;i<count;i++)out.push({id,seat,slot:"play",entry:"summon",evolved:false,context:null,seq:to,inferred:true});
   }
  }
  previous=step.after;
 }
 return out;
}
// Align only complete histories verified to be zero-based.
export function voiceSpectateInfo(info){
 const logs=info?.logs,n=Number(info?.actionCount);
 if(!Number.isSafeInteger(n)||n<1||Number(info?.current?.seq)!==n||!Array.isArray(logs)||logs.length!==n)return info;
 const ordered=[...logs].sort((a,b)=>Number(a.seq)-Number(b.seq));
 if(!ordered.every((l,i)=>l.seq!=null&&Number(l.seq)===i))return info;
 return {...info,logs:ordered.map(l=>({...l,seq:Number(l.seq)+1}))};
}
// Verified card-specific settlement rules, never a generic heal-to-skill guess.
// Card-specific catalogue-reviewed rules. Net settlement is evidence, not engine attribution.
export const endTurnSkillRules=Object.freeze({"10113210":"comboDraw","10153110":"leaderHeal","10222110":"superBuff","10342110":"friendlyHeal","10402110":"friendlyHeal","10411120":"evolve","10441120":"superBuff","10452110":"enemyBoard","10454110":"enemyBoard","10461120":"evolvedDamage","10523110":"summon","10524110":"anyDamage","10544110":"justice","10564110":"evolvedDamage","10642120":"evolve","10673110":"enemyBoard","10704120":"hand","10713110":"comboDraw","10714120":"enemyBoard","10742120":"leaderHeal","10842110":"hand","10854120":"leaderHeal","10863210":"hand","10962110":"leaderHeal","11012120":"hand","90011120":"evolve","90073110":"leaderHeal","90073120":"enemyLife","90073130":"enemyBoard"});
const num=v=>v==null||v===""||!Number.isFinite(Number(v))?null:Number(v);
const cmp=(a,b,op)=>num(a)!=null&&num(b)!=null&&op(Number(a),Number(b));
const up=(a,b)=>cmp(a,b,(x,y)=>y>x),down=(a,b)=>cmp(a,b,(x,y)=>y<x);
const unique=(list,id)=>{const found=(list||[]).filter(c=>String(cardId(c))===String(id));return found.length===1?found[0]:null;};
const count=(list,id)=>(list||[]).filter(c=>String(cardId(c))===String(id)).length;
const hp=c=>num(c?.maxDefense)!=null&&num(c?.damage)!=null?Number(c.maxDefense)-Number(c.damage):num(c?.defense);
const follower=c=>c?.type==="follower";
const changedBoard=(a,b,predicate)=>Array.isArray(a?.board)&&Array.isArray(b?.board)&&a.board.some(c=>{
 if(!follower(c))return false;
 const id=cardId(c),old=unique(a.board,id),fresh=unique(b.board,id);
 return !!old&&(fresh||count(b.board,id)===0)&&predicate(old,fresh);
});
const boardDamage=(a,b)=>changedBoard(a,b,(x,y)=>!y||down(hp(x),hp(y))||down(x.attack,y.attack));
const boardHeal=(a,b)=>changedBoard(a,b,(x,y)=>!!y&&down(x.damage,y.damage));
const buff=(a,b,onlySuper=false)=>changedBoard(a,b,(x,y)=>!!y&&(!onlySuper||on(x.isSuperEvolved))&&(up(x.attack,y.attack)||up(x.maxDefense,y.maxDefense)));
const leaderHeal=(a,b)=>up(a?.life,b?.life);
const leaderDamage=(a,b)=>down(a?.life,b?.life);
const handGain=(a,b)=>up(a?.handCount??a?.hand?.length,b?.handCount??b?.hand?.length);
function matchesEndTurnRule(type,c,next,old,fresh,enemyOld,enemyFresh){
 switch(type){
  case "leaderHeal":return leaderHeal(old,fresh);
  case "friendlyHeal":return leaderHeal(old,fresh)||(String(cardId(c))==="10342110"?down(c.damage,next.damage):boardHeal(old,fresh));
  case "enemyBoard":return boardDamage(enemyOld,enemyFresh);
  case "enemyLife":return leaderDamage(enemyOld,enemyFresh);
  case "anyDamage":return boardDamage(enemyOld,enemyFresh)||(evo(c)&&(boardDamage(old,fresh)||leaderDamage(old,fresh)||leaderDamage(enemyOld,enemyFresh)));
  case "justice":return evo(c)?leaderDamage(enemyOld,enemyFresh):leaderHeal(old,fresh)||boardDamage(enemyOld,enemyFresh);
  case "evolvedDamage":return evo(c)&&(boardDamage(old,fresh)||boardDamage(enemyOld,enemyFresh));
  case "hand":return handGain(old,fresh);
  case "comboDraw":return num(old.combo)!=null&&num(old.combo)>=3&&handGain(old,fresh);
  case "evolve":return !evo(c)&&evo(next);
  case "summon":return count(fresh.board,"90021120")>count(old.board,"90021120");
  case "superBuff":return (old.board||[]).some(x=>on(x.isSuperEvolved))&&buff(old,fresh,String(cardId(c))==="10441120");
  default:return false;
 }
}
function observedEndTurnSkills(before,after,confirmed,logs,steps,events){
 const out=[];
 const boundaries=Array.isArray(steps)&&steps.length?steps.filter(s=>s.exact&&s.before&&s.after):[{before,after}];
 for(const step of boundaries){
  const a=step.before,b=step.after,from=Number(a.seq),to=Number(b.seq);
  if(!Number.isFinite(from)||to!==from+1)continue;
  const own=Number(a.yourSeat);
  const acknowledged=from===Number(before.seq)&&confirmed?.actionType==="end_turn"&&[0,1].includes(own);
  const endings=(Array.isArray(logs)?logs:[]).filter(l=>Number(l.seq)===to&&l.actionType==="end_turn"&&l.seat!=null&&[0,1].includes(Number(l.seat)));
  const seats=new Set(endings.map(l=>Number(l.seat)));
  if(acknowledged)seats.add(own);
  if(seats.size!==1)continue;
  const seat=[...seats][0],old=player(a,seat),fresh=player(b,seat);
  if(!old||!fresh)continue;
  const candidates=(old.board||[]).filter(c=>["follower","amulet"].includes(c.type)&&Object.hasOwn(endTurnSkillRules,String(cardId(c))));
  for(const c of candidates){
   const id=String(cardId(c)),next=unique(fresh.board,id);
   if(!unique(old.board,id)||!next||next.type!==c.type)continue;
   if(!matchesEndTurnRule(endTurnSkillRules[id],c,next,old,fresh,player(a,1-seat),player(b,1-seat)))continue;
   if(events.some(e=>e.id===id&&e.seat===seat&&e.seq===to&&e.slot==="skill"))continue;
   out.push({id,seat,slot:"skill",evolved:evo(c)||evo(next),context:null,seq:to,inferred:true,settlement:true});
  }
 }
 return out;
}
export function transitionVoiceEvents(before,after,confirmed,logs,catalogue={},steps=null){
 const from=Number(before?.seq),to=Number(after?.seq);
 if(!before||!after||before.gameId!==after.gameId||Number(before.yourSeat)!==Number(after.yourSeat)||before.seq==null||after.seq==null||!Number.isFinite(from)||!Number.isFinite(to)||to<=from||String(after.phase).startsWith("mulligan")||String(before.phase).startsWith("mulligan"))return [];
 const own=confirmedVoiceEvent(before,confirmed),out=own?[{...own,seq:from+1}]:[];
 const deaths=[destroyedDelta(before,after,0),destroyedDelta(before,after,1)];
 const index=historyNameIndex(catalogue),seen=new Set();
 for(const l of (Array.isArray(logs)?[...logs]:[]).sort((a,b)=>Number(a.seq)-Number(b.seq))){
  if(l.seq==null||!Number.isFinite(Number(l.seq))||Number(l.seq)<=from||Number(l.seq)>to)continue;
  const ev=logVoiceEvent(l,catalogue,index,before,to-from===1);
  if(!ev)continue;
  if(ev.slot==="destroy"&&deaths[ev.seat]!==null)continue;
  // Suppress only the same acknowledged move, not its summoned followers
  // or other independently logged actions on the same side.
  if(own&&ev.seat===own.seat&&ev.id===own.id&&ev.slot===own.slot&&!ev.entry&&Number(l.seq)===from+1)continue;
  const key=JSON.stringify([l.seq,l.seat,l.description,ev.id,ev.slot]);
  if(seen.has(key))continue;
  seen.add(key);out.push(ev);
 }
 // Avoid generic activation plus explicit effect playing the same line.
 const activated=out.filter(e=>e.slot==="skill");
 for(let i=out.length-1;i>=0;i--){
  const e=out[i];
  if(e.slot==="act"&&activated.some(s=>s.seq===e.seq&&s.seat===e.seat&&s.id===e.id))out.splice(i,1);
 }
 out.push(...observedEntryVoices(before,after,out,logs,steps));
 out.push(...observedEndTurnSkills(before,after,confirmed,logs,steps,out));
 out.sort((a,b)=>a.seq-b.seq);
 for(const d of deaths)if(d)out.push(...d);
 return out;
}
export function resolveCardVoice(index,event){
 if(index?.schema!==1||index.language!=="jpn"||index.baseUrl!==ORIGIN||!event||!Object.hasOwn(index.cards||{},String(event.id)))return null;
 // Current client uses the official base art; a skin is never selected by
 // guessing its numeric suffix. Explicitly supplied known variants are allowed.
 const variant=event.variant||"base",variants=index.cards[String(event.id)];
 const slots=Object.hasOwn(variants,variant)?variants[variant]:null;
 if(!slots)return null;
 const valid=slot=>Object.hasOwn(slots,slot)&&Array.isArray(slots[slot])&&typeof slots[slot][0]==="string"&&pathOK.test(slots[slot][0]);
 const result=slot=>({slot,url:ORIGIN+slots[slot][0],id:String(event.id),variant});
 if(event.slot==="play"&&event.context&&Array.isArray(event.context.own)&&Array.isArray(event.context.enemy)){
  const {own,enemy}=event.context,eligible=[];
  for(const slot of Object.keys(slots)){
   if(!/^play_(?:pair|cross|token)_/.test(slot)||!valid(slot))continue;
   const t=slots[slot][1];
   if(!t||!["pair","cross","token"].includes(t.kind)||typeof t.self!=="boolean"||!Array.isArray(t.partners)||!t.partners.length||!Array.isArray(t.excluded))continue;
   // Arena currently does not expose trustworthy skin IDs for partners.
   if(t.excluded.length)continue;
   const field=t.self?own:[...own,...enemy];
   if(t.partners.every(id=>field.includes(String(id))))eligible.push(slot);
  }
  // The index does not document game-internal priority. Never pick at random
  // when multiple special lines are simultaneously eligible.
  if(eligible.length===1)return result(eligible[0]);
 }
 const choices=event.slot==="act"?(event.evolved?["act","evo_skill","skill"]:["act","skill"]):
  event.evolved&&["attack","destroy","skill"].includes(event.slot)?["evo_"+event.slot,event.slot]:
  /^play_(?:enhance|accelerate|crystallize)$/.test(event.slot)?[event.slot,"play"]:[event.slot];
 for(const slot of choices)if(valid(slot))return result(slot);
 return null;
}

// Start voices on a short presentation timeline rather than waiting for the
// previous clip to end. Every instance owns its own HTMLAudioElement.
export const voiceTiming=Object.freeze({spacing:140,maxChannels:8,maxPending:24,maxAge:4000});
export class CardVoicePlayer{
 constructor({loadIndex,makeAudio=()=>new Audio(),status=()=>{},now=()=>Date.now(),spacing=voiceTiming.spacing,maxChannels=voiceTiming.maxChannels}){
  Object.assign(this,{loadIndex,makeAudio,status,now,spacing:Math.max(0,spacing),maxChannels:Math.max(1,Math.min(8,maxChannels)),enabled:false,volume:.7,index:null,indexRequest:null,queue:[],running:false,generation:0,active:new Map(),nextStart:0,waitCancel:null});
 }
 setEnabled(value){this.enabled=!!value;if(!this.enabled)this.reset();else this.status("日语语音已开启");}
 mixVolume(){
  // Conservative gain sharing reduces clipping when multiple clips overlap.
  const gain=this.volume/Math.sqrt(Math.max(1,this.active.size));
  for(const audio of this.active.keys())audio.volume=gain;
 }
 setVolume(value){const n=Number(value);if(Number.isFinite(n))this.volume=Math.min(1,Math.max(0,n));this.mixVolume();}
 reset(){
  this.generation++;this.queue=[];this.nextStart=0;
  this.waitCancel?.();this.waitCancel=null;this.running=false;
  for(const finish of [...this.active.values()])finish("cancel");
  this.active.clear();
 }
 async getIndex(){
  if(this.index)return this.index;
  if(!this.indexRequest)this.indexRequest=Promise.resolve().then(this.loadIndex).then(x=>{
   if(x?.schema!==1||x.language!=="jpn"||x.baseUrl!==ORIGIN||!x.cards)throw Error("语音索引无效");
   return this.index=x;
  });
  return this.indexRequest;
 }
 enqueue(events){
  if(!this.enabled||!Array.isArray(events)||!events.length)return;
  this.queue.push(...events.map(event=>({event,at:this.now()})));
  if(this.queue.length>voiceTiming.maxPending)this.queue=this.queue.slice(-voiceTiming.maxPending);
  if(!this.running)void this.pump();
 }
 wait(ms){
  return new Promise(resolve=>{
   const done=()=>{clearTimeout(timer);if(this.waitCancel===done)this.waitCancel=null;resolve();};
   const timer=setTimeout(done,Math.max(0,ms));
   this.waitCancel=done;
  });
 }
 async pump(){
  const stamp=this.generation;this.running=true;
  try{
   const index=await this.getIndex();
   while(this.enabled&&stamp===this.generation&&this.queue.length){
    const delay=this.nextStart-this.now();
    if(delay>0)await this.wait(delay);
    if(!this.enabled||stamp!==this.generation||!this.queue.length)break;
    const {event,at}=this.queue.shift();if(this.now()-at>voiceTiming.maxAge)continue;
    const voice=resolveCardVoice(index,event);if(!voice)continue;
    // Under heavy bursts, retire the oldest still-playing clip instead of
    // building a seconds-long backlog. Four entrance voices never hit this cap.
    while(this.active.size>=this.maxChannels)this.active.values().next().value("cancel");
    this.nextStart=this.now()+this.spacing;
    void this.play(voice,stamp).then(state=>{
     if(stamp!==this.generation)return;
     if(state==="blocked"){this.queue=[];this.status("浏览器阻止自动播放，请在对局设置中试听后继续。");}
     else if(state==="error")this.status("部分语音暂不可用，已跳过。");
    }).catch(()=>{if(stamp===this.generation)this.status("部分语音暂不可用，已跳过。");});
    // Yield even with a zero test spacing, so rejected play promises settle.
    if(this.spacing===0)await this.wait(0);
   }
  }catch{if(stamp===this.generation){this.queue=[];this.status("语音索引加载失败，可关闭后重新开启。");this.indexRequest=null;}}
  finally{if(stamp===this.generation){this.running=false;if(this.enabled&&this.queue.length)void this.pump();}}
 }
 play(voice,stamp){
  return new Promise(resolve=>{
   if(!this.enabled||stamp!==this.generation)return resolve("cancel");
   const audio=this.makeAudio();
   let done=false,timer;
   const finish=state=>{
    if(done)return;done=true;clearTimeout(timer);
    audio.onended=audio.onerror=null;
    this.active.delete(audio);
    try{audio.pause();audio.removeAttribute("src");audio.load();}catch{}
    this.mixVolume();resolve(state);
   };
   this.active.set(audio,finish);
   audio.crossOrigin="anonymous";audio.preload="none";this.mixVolume();
   audio.onended=()=>finish("ended");audio.onerror=()=>finish("error");
   timer=setTimeout(()=>finish("error"),12000);
   try{audio.src=voice.url;Promise.resolve(audio.play()).catch(e=>finish(e?.name==="NotAllowedError"?"blocked":"error"));}catch(e){finish(e?.name==="NotAllowedError"?"blocked":"error");}
  });
 }
}
