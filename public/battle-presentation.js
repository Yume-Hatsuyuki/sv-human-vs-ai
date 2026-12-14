import {historyNameIndex,visualLog,effectLogSource} from "./core.js";
const idOf=c=>c?.card?.cardId??c?.cardId;
const player=(s,seat)=>seat===0?s?.battle?.first:s?.battle?.second;
const validSeat=s=>s!=null&&[0,1].includes(Number(s));
const num=x=>x!=null&&x!==""&&Number.isFinite(Number(x))?Number(x):null;
const same=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
// Visual slot projection, never an Arena action index.
export function boardSlotIndex(zone,count,index){
 if(!Number.isInteger(count)||count<1||count>5||!Number.isInteger(index)||index<0||index>=count)return null;
 const slot=Math.floor((5-count)/2)+index;
 return zone==="enemy"?4-slot:slot;
}
const moves={Play:"play",PlayEnhanced:"play",PlayAsAccelerate:"play",PlayAsAmulet:"play",Attack:"attack",AttackLeader:"attack",Evolve:"evolve",SuperEvolve:"super_evolve",Act:"act",Fuse:"fuse"};
function uniqueIndex(list,id){
 if(id==null||!Array.isArray(list))return null;
 const matches=list.flatMap((c,i)=>same(idOf(c),id)?[i]:[]);
 return matches.length===1?matches[0]:null;
}
function confirmedStep(before,a){
 if(a?.actionType!=="move"||!moves[a.moveKind]||!validSeat(before.yourSeat))return null;
 const seat=Number(before.yourSeat),kind=moves[a.moveKind],zone=kind==="play"||kind==="fuse"?"hand":"board";
 const index=num(a.index),source=player(before,seat)?.[zone]?.[index],id=a.cardId??idOf(source);
 return {kind,seat,id:id==null?null:String(id),sourceIndex:index,sourceZone:zone,
  targetLeader:a.moveKind==="AttackLeader",targetIndex:a.moveKind==="Attack"?num(a.target):null,
  targetId:a.moveKind==="Attack"?(a.targetCardId??idOf(player(before,1-seat)?.board?.[num(a.target)])):null,
  confirmed:true,label:a.moveKind==="PlayEnhanced"?"爆能强化":a.moveKind==="PlayAsAccelerate"?"激奏":a.moveKind==="PlayAsAmulet"?"结晶":null};
}
function logStep(l,cards,index){
 if(!validSeat(l?.seat))return null;
 const d=String(l.description??"").trim();let kind;
 const move=String(l.moveKind??"").toLowerCase();
 const effectSource=effectLogSource(l,cards,index);
 if(effectSource!=null)kind="skill";
 else if(move==="superevolve")kind="super_evolve";
 else if(move==="evolve")kind="evolve";
 else if(/(?:を|が)超進化|超进化(?:$|[ （(。！!])|超進化した/.test(d))kind="super_evolve";
 else if(/(?:を|が)進化|进化(?:$|[ （(。！!])|進化した/.test(d))kind="evolve";
 else if(/をプレイ|を使用|(?:エンハンス|アクセラレート|結晶)で(?:使用|プレイ)|使用(?:$|[ （(。！!])/.test(d)||/^(?:play|playenhanced|playasaccelerate|playasamulet)$/i.test(String(l.moveKind??"")))kind="play";
 else if(/に攻撃|を攻撃|で(?:.*)攻撃|攻击(?:主战者|$|[ （(。！!])/.test(d)||/^(?:Attack|AttackLeader)$/i.test(String(l.moveKind??"")))kind="attack";
 else if(move==="act"||/を(?:起動|アクト)|アクトした|启动(?:$|[ （(。！!])/.test(d))kind="act";
 else if(/を融合|融合(?:$|[ （(。！!])/.test(d))kind="fuse";
 else if(/を召喚|召唤(?:$|[ （(。！!])/.test(d))kind="summon";
 else if(/ターン終了|结束回合|回合结束/.test(d))kind="turn";
 else return null;
 const v=visualLog(l,cards,index),id=kind==="skill"?effectSource:l.cardId??v.ids[0]??null;
 const targetLeader=kind==="attack"&&(l.moveKind==="AttackLeader"||/リーダー|主战者/.test(d)&&v.ids.length<=1);
 const targetId=kind==="attack"&&!targetLeader?(l.targetCardId??(v.ids.length===2?v.ids.find(x=>!same(x,id)):null)):null;
 return {kind,seat:Number(l.seat),id:id==null?null:String(id),sourceIndex:null,sourceZone:kind==="play"||kind==="fuse"?"hand":"board",targetLeader,targetIndex:null,targetId,label:v.text,confirmed:false};
}
// Never consume firstHand/secondHand from a live spectate frame. Only
// explicitly public board, leader, and publicHand fields are normalized.
function frameScene(frame,previous){
 if(!frame||num(frame.seq)==null||!frame.first||!frame.second)return null;
 const result={...previous,seq:frame.seq,battle:{...previous.battle}};
 for(const side of ["first","second"]){
  const p=frame[side],old=previous.battle?.[side];
  if(!old||!Array.isArray(p.board)||num(p.life)==null||p.board.some(c=>idOf(c)==null))return null;
  const units=p.board.slice().sort((a,b)=>(num(a.index)??0)-(num(b.index)??0)).map(c=>({...c,card:{cardId:idOf(c),form:c.card?.form??"base"},
   maxDefense:c.maxDefense??c.defense,damage:c.damage??(num(c.defense)!=null&&num(c.maxDefense??c.defense)!=null?Number(c.maxDefense??c.defense)-Number(c.defense):0)}));
  result.battle[side]={...old,board:units,life:p.life};
  for(const k of ["pp","maxPp","turnCount","ep","sep","handCount","deckCount","graveyardCount","banishedCount"])if(num(p[k])!=null)result.battle[side][k]=p[k];
  // An omitted publicHand is not an empty hand. Keep the last known
  // list marked pending until the next authoritative public snapshot.
  const validPublic=Array.isArray(p.publicHand)&&p.publicHand.every(c=>idOf(c)!=null);
  if(validPublic){
   result.battle[side].publicHand=p.publicHand.map(c=>({cardId:idOf(c),form:c.card?.form??c.form??"base"}));
   result.battle[side].publicHandPending=false;
  }else result.battle[side].publicHandPending=true;
 }
 if(num(frame.turnCount)!=null)result.battle.totalTurns=frame.turnCount;
 return result;
}
export function presentationPlan(before,after,confirmed,info,cards={}){
 const from=num(before?.seq),to=num(after?.seq);
 if(!before?.battle||!after?.battle||before.gameId!==after.gameId||!validSeat(before.yourSeat)||Number(before.yourSeat)!==Number(after.yourSeat)||from==null||to==null||to<=from)return [];
 const index=historyNameIndex(cards),known=confirmedStep(before,confirmed),groups=new Map(),seen=new Set();
 let acknowledged=false;
 const get=seq=>{if(!groups.has(seq))groups.set(seq,{seq,actions:[],frame:null});return groups.get(seq);};
 for(const l of Array.isArray(info?.logs)?info.logs:[]){
  const seq=num(l.seq);if(seq==null||seq<=from||seq>to)continue;
  const a=logStep(l,cards,index);if(!a)continue;
  // Identical descriptions at one sequence can represent multiple copies
  // or repeated attacks. Only suppress one matching acknowledged move, or
  // a repeated stable log ID when one is actually provided.
  if(known&&!acknowledged&&seq===from+1&&a.seat===known.seat&&a.kind===known.kind&&(!a.id||!known.id||same(a.id,known.id))){acknowledged=true;continue;}
  const logId=l.logId??l.eventId;
  if(logId!=null){const key=JSON.stringify([seq,l.seat,logId]);if(seen.has(key))continue;seen.add(key);}
  get(seq).actions.push(a);
 }
 if(known)get(from+1).actions.unshift(known);
 for(const f of Array.isArray(info?.replayFrames)?info.replayFrames:[]){
  const seq=num(f.seq);if(seq==null||seq<=from||seq>=to)continue;
  // Multiple frames with the same seq may be ambiguous; retain the last
  // public state at that action boundary, never infer hidden intermediate rules.
  if(frameScene(f,before))get(seq).frame=f;
 }
 get(to);
 let scene=before;
 return [...groups.values()].sort((a,b)=>a.seq-b.seq).map(g=>{
  const next=g.seq===to?after:g.frame?frameScene(g.frame,scene):null;
  const step={seq:g.seq,actions:g.actions,before:scene,after:next,exact:!!next,final:g.seq===to};
  if(next)scene=next;
  return step;
 });
}
export function locatePresentationAction(scene,action){
 const seat=Number(action?.seat),own=Number(scene?.yourSeat);
 if(!validSeat(action?.seat)||!validSeat(scene?.yourSeat))return null;
 const zone=seat===own?"board":"enemy",opposite=zone==="board"?"enemy":"board";
 const list=player(scene,seat)?.board||[];
 // An enemy's hidden hand never becomes an accessible source card.
 const sourceZone=action.sourceZone==="hand"?(seat===own?"hand":"hidden"):zone;
 const sourceList=sourceZone==="hand"?player(scene,seat)?.hand:sourceZone==="hidden"?[]:list;
 let sourceIndex=action.confirmed&&action.sourceIndex!=null&&same(idOf(sourceList?.[action.sourceIndex]),action.id)?action.sourceIndex:uniqueIndex(sourceList,action.id);
 const targets=player(scene,1-seat)?.board||[];
 const targetIndex=action.confirmed&&action.targetIndex!=null&&same(idOf(targets[action.targetIndex]),action.targetId)?action.targetIndex:uniqueIndex(targets,action.targetId);
 return {zone,sourceZone,sourceIndex,targetZone:opposite,targetIndex,targetLeader:action.targetLeader===true};
}
// An explicit evolution event establishes its visual state even if Arena
// has not supplied a separate settlement snapshot. Do not infer any numbers,
// damage, keywords, points, or other rules from that event.
export function evolutionPresentationState(scene,action){
 if(!["evolve","super_evolve"].includes(action?.kind))return scene;
 const loc=locatePresentationAction(scene,action);
 if(!loc||loc.sourceIndex==null||loc.sourceZone==="hand"||loc.sourceZone==="hidden")return scene;
 const side=Number(action.seat)===0?"first":"second",p=scene.battle[side],unit=p.board[loc.sourceIndex];
 if(!unit||unit.type!=="follower")return scene;
 const superEvolved=action.kind==="super_evolve"||unit.isSuperEvolved===true;
 if(unit.isEvolved===true&&unit.isSuperEvolved===superEvolved)return scene;
 const board=p.board.slice();
 board[loc.sourceIndex]={...unit,isEvolved:true,isSuperEvolved:superEvolved};
 return {...scene,battle:{...scene.battle,[side]:{...p,board}}};
}
// Intersect the ray connecting card centers with both rectangles. The
// moving card stops at the target's near edge, not inside its center.
export function collisionVector(source,target,scale=.92){
 if(!source||!target)return null;
 const sx=source.left+source.width/2,sy=source.top+source.height/2,tx=target.left+target.width/2,ty=target.top+target.height/2;
 const dx=tx-sx,dy=ty-sy,distance=Math.hypot(dx,dy);
 if(!Number.isFinite(distance)||distance<1)return {x:0,y:0};
 const ux=dx/distance,uy=dy/distance;
 const edge=(w,h)=>Math.min(Math.abs(ux)>1e-6?w/2/Math.abs(ux):Infinity,Math.abs(uy)>1e-6?h/2/Math.abs(uy):Infinity);
 const travel=Math.max(0,distance-edge(source.width*scale,source.height*scale)-edge(target.width,target.height)+Math.min(10,distance*.03));
 return {x:ux*travel,y:uy*travel};
}
