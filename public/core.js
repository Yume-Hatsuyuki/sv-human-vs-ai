const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
export function decodeDeck(text) {
  let hash = text.trim();
  if (/^https?:/i.test(hash)) {
    const url = new URL(hash);
    // NetEase's in-game QR wraps a deck URL as "?codehttps://..."
    // without a parameter delimiter. Read the embedded hash locally.
    const nested = url.hostname === "sv.163.com"
      ? url.search.match(/^\?code(?:=)?(https?:\/\/ma68sv2\.game\.163\.com\/[^\s]+)$/i)
      : null;
    hash = url.searchParams.get("hash") || (nested ? new URL(nested[1]).searchParams.get("hash") : "") || "";
  }
  const pieces = hash.split(".");
  const ids =
    pieces.length === 42
      ? pieces
          .slice(2)
          .map((code) =>
            /^[\w-]{4,5}$/.test(code)
              ? [...code].reduce((n, c) => n * 64 + alphabet.indexOf(c), 0)
              : NaN,
          )
      : hash.split(/[\s,，]+/).map(Number);
  if (
    ids.length !== 40 ||
    ids.some(
      (id) => !/^\d{8}$/.test(id) || ids.filter((n) => n === id).length > 3,
    )
  )
    throw Error("需要 40 张卡，每种最多 3 张。请检查二维码、链接或卡牌 ID。");
  return ids;
}
// Text fragment navigation is best effort: the official SPA owns its DOM.
export function arenaResignUrl(opponentName,agentName){
 const base="https://sv-ai-arena.dev/my";
 const encode=text=>encodeURIComponent(text).replace(/-/g,"%2D");
 const enemy=String(opponentName??"").trim();
 const own=String(agentName??"").trim();
 // The match link is identical across Japanese, English and Chinese locales.
 if(enemy)return base+"#:~:text="+encode("vs "+enemy+" ·");
 if(own)return base+"#:~:text="+encode(own);
 return base;
}

export function payload(seq, a, choices = []) {
  const { actionType, moveKind, index, cardId, target, targetCardId } = a;
  const base = { expectedSeq: seq, actionType };
  if (actionType === "mulligan") return { ...base, returnIndices: choices };
  if (actionType === "end_turn") return base;
  return { ...base, moveKind, index, cardId, target, targetCardId, choices };
}

 
// Visual readiness is separate from evolution and server-authorized targets.
export function cardActions(actions, zone, index) {
  if (!["hand", "board"].includes(zone)) return [];
  return actions.filter(a => a.actionType === "move" && a.index != null &&
    +a.index === index && typeof a.moveKind === "string" &&
    a.moveKind !== "ExtraPp" &&
    zone === (a.moveKind.startsWith("Play") || a.moveKind === "Fuse" ? "hand" : "board"));
}
export function readiness(zone, card, ops, ownTurn, enemyBoard = []) {
  if (!ownTurn) return "";
  if (zone === "hand") return ops.length ? "ready-blue" : "";
  if (zone !== "board") return "";
  // Gold marks a currently legal amulet activation, not merely printed Act text.
  if (card.type === "amulet") return ops.some(a => a.moveKind === "Act") ? "ready-gold" : "";
  if (card.type !== "follower") return "";
  // Explicit legal attacks are authoritative. Never infer readiness from
  // empty-board Rush fallback while the card is sealed.
  if (ops.some(a => a.moveKind === "AttackLeader")) return "ready-blue";
  const keywords = c => [...readKeywords(c.keywords).ids,...readKeywords(c.kwMod).ids];
  const ownKeywords=keywords(card),storm=ownKeywords.includes(1);
  if (ops.some(a => a.moveKind === "Attack")) {
    // Readiness describes the follower's attack capability, not a temporary
    // Ward target restriction. Actual targets still come from legalActions.
    const ward = Array.isArray(enemyBoard) && enemyBoard.some(c => c.type === "follower" && keywords(c).includes(0));
    const established = [false,0,"0","false"].includes(card.playedThisTurn);
    if (ward && (established || storm)) return "ready-blue";
    return "ready-yellow";
  }
  // An unused Rush follower retains its yellow capability cue even when
  // there is no opposing follower to attack. Never invent a legal move.
  const on=v=>v===true||v===1||v==="1"||v==="true";
  const off=v=>v===false||v===0||v==="0"||v==="false";
  const noTargets=Array.isArray(enemyBoard)&&enemyBoard.every(c=>c.type==="amulet");
  const count=card.attacksThisTurn;
  const fresh=count!=null&&count!==""&&Number(count)===0;
  const unused=!on(card.used)&&!on(card.usedThisTurn)&&(off(card.used)||fresh)&&(count==null||fresh);
  const rush=ownKeywords.includes(2)||on(card.rushReady)||on(card.isEvolved)||on(card.isSuperEvolved);
  if(noTargets&&on(card.playedThisTurn)&&rush&&!storm&&unused&&Number(card.attack)>0&&!attackSealed(card)&&!on(card.abilitiesLost)&&!on(card.markedForDestroy))return "ready-yellow";
  return "";
}
export function originalCosts(mask) {
  return Array.from({length: 24}, (_, i) => i).filter(i => (Number(mask || 0) >>> i) & 1);
}

export function extraPpStatus(player, ownTurn) {
  const turn=Number(player.turnCount)||0, early=turn<=5;
  if (!player.isSecond) return {available:false,label:"先手"};
  if (player.extraPpUsedThisTurn || player.extraPpSpentThisTurn)
    return {available:false,label:"本回合已使用"};
  const used=early?player.extraPpEarlyUsed:player.extraPpLateUsed;
  if (used) return {available:false,label:early?"后期可再次使用":"已使用"};
  return {available:!!ownTurn,label:ownTurn?"可用 · 自动消耗":"等待己方回合"};
}

 
const plainFixture = v => v!==null && typeof v==="object" && !Array.isArray(v);
function mergeFixture(base, patch) {
  if(!plainFixture(patch))return JSON.parse(JSON.stringify(patch));
  const out=plainFixture(base)?JSON.parse(JSON.stringify(base)):{};
  for(const [key,value] of Object.entries(patch)){
    if(["__proto__","constructor","prototype"].includes(key))continue;
    out[key]=plainFixture(value)?mergeFixture(out[key],value):JSON.parse(JSON.stringify(value));
  }
  return out;
}
export function loadFixture(input, baseline) {
  const entries=Array.isArray(input)?input:Array.isArray(input?.frames)?input.frames:[input];
  if(!entries.length||entries.length>200)throw Error("需要 1–200 帧局面");
  let state=baseline;
  return entries.map((entry,i)=>{
    if(!plainFixture(entry))throw Error("第 "+(i+1)+" 帧不是 JSON 对象");
    const patch=entry.state??entry;
    if(!plainFixture(patch))throw Error("无效的 state");
    state=mergeFixture(state,patch);
    if(![0,1].includes(Number(state.yourSeat))||typeof state.isYourTurn!=="boolean"||typeof state.phase!=="string"||!["playing","finished"].includes(state.status)||!Array.isArray(state.legalActions))throw Error("缺少或错误的 Arena 局面字段");
    for(const p of [state.battle?.first,state.battle?.second]){
      if(!plainFixture(p)||!Array.isArray(p.board)||p.board.length>5||!p.board.every(c=>plainFixture(c)&&c.card?.cardId!=null)||(p.hand!=null&&(!Array.isArray(p.hand)||p.hand.length>9||!p.hand.every(c=>plainFixture(c)&&c.card?.cardId!=null))))throw Error("战场 / 手牌结构无效");
    }
    const action=entry.state?entry.action:null;
    if(action!=null&&(!plainFixture(action)||!["move","end_turn","mulligan"].includes(action.actionType)))throw Error("无效的帧 action");
    return {state,action:action||null};
  });
}
export function fixtureActionMatches(expected,actual,choices=[]) {
  if(!expected||expected.actionType!==actual.actionType)return false;
  for(const key of ["moveKind","index","target","cardId","targetCardId"]){
    if(expected[key]!=null&&String(expected[key])!==String(actual[key]))return false;
  }
  const wanted=expected.returnIndices??expected.choices;
  return wanted==null||Array.isArray(wanted)&&wanted.length===choices.length&&wanted.every((v,i)=>String(v)===String(choices[i]));
}

 
// Adapt documented public snapshots without inventing legal moves.
export function replayState(replay,index,seat=1) {
  const frames=replay?.replayFrames, frame=frames?.[index];
  if(replay?.status!=="finished" || !replay.handsRevealed || !frame || ![0,1].includes(seat))
    throw Error("需要已结束且公开手牌的完整重播");
  function player(p,hand,isSecond) {
    if(!p||!Array.isArray(p.board)||!Array.isArray(hand))throw Error("重播局面缺少战场或手牌");
    const card=c=>({...c,card:{cardId:c.cardId,form:"base"},name:c.name});
    return {...p,isSecond,hand:hand.slice().sort((a,b)=>Number(a.index)-Number(b.index)).map(card),
      board:p.board.slice().sort((a,b)=>Number(a.index)-Number(b.index)).map(c=>({...card(c),
        maxDefense:c.maxDefense??c.defense,damage:c.defense==null?0:Number(c.maxDefense??c.defense)-Number(c.defense)})),
      destroyedFollowers:(p.destroyedFollowerCardIds||[]).map(cardId=>({cardId,form:"base"})),
      artifactKinds:(p.artifactKindCardIds||[]).map(cardId=>({cardId,form:"base"})),
      publicSpent:null,playedOrigCostMask:null,crests:(p.crests||[]).map(c=>({...c,definition:c.definition??c.name}))};
  }
  const done=index===frames.length-1;
  return {gameId:replay.gameId,seq:frame.seq,phase:frame.phase,status:done?"finished":"playing",yourSeat:seat,
    isYourTurn:false,legalActions:[],battle:{totalTurns:frame.turnCount,first:player(frame.first,frame.firstHand,false),
      second:player(frame.second,frame.secondHand,true),winner:done?replay.winnerSeat:null,isDraw:false,isBothLose:false}};
}


// Battle DTO keywords are numeric bitsets. Public replay keywords are strings;
// recognize numeric strings and known names, retaining unknown names verbatim.
const keywordDefs = [
 ["守护","守","guard","Ward|Guard|守護"],
 ["疾驰","驰","swift","Storm|疾馳|疾走"],
 ["突进","突","swift","Rush|突進"],
 ["毁灭","毁灭","danger","Bane|必殺|必杀|毀滅"],
 ["虹吸","虹吸","buff","Drain|吸血|ドレイン"],
 ["屏障","盾","guard","Barrier|バリア"],
 ["离场时消失","消","danger","BanishOnLeave|離場時消失|离场消失|場を離れるとき消滅"],
 ["灵气","灵","guard","Aura|靈氣|オーラ"],
 ["威慑","威慑","guard","Intimidate|Intimidation|威壓|威压|威懾|威圧"],
 ["潜行","潜行","guard","Ambush|Stealth|潛行|潜伏|潛伏"],
 ["无视守护","穿","swift","IgnoreWard|無視守護|守護無視"],
 ["2次攻击","双","swift","DoubleAttack|AttackTwice|攻击两次"],
 ["3次攻击","三","swift","TripleAttack|AttackThrice|攻击三次"],
 ["无法攻击","禁","danger","CannotAttack|CantAttack|無法攻擊|攻击不能|攻撃不能|攻撃できない|攻撃不可"],
 ["受到的伤害上限为3","限3","guard","DamageCap3|受到的傷害上限為3"],
 ["免疫能力破坏","免毁","guard","DestroyImmune|ImmuneToEffectDestruction|免疫能力破壞|不会被能力破坏|能力で破壊されない|能力によって破壊されない"],
 ["对手能力只能指定自身为目标","嘲","guard","MustTarget|對手能力只能指定自身為目標"],
];
const keywordNames = new Map(keywordDefs.flatMap(([label,short,tone,aliases],i)=>
 [label,...aliases.split("|")].map(s=>[s.toLowerCase().replace(/[\s_-]/g,""),i])));
function readKeywords(value) {
 if(value==null||value==="")return {ids:[],unknown:[]};
 if(typeof value==="number" || /^\d+$/.test(String(value).trim())){
   const n=Number(value);
   if(!Number.isSafeInteger(n)||n<0)return {ids:[],unknown:[String(value)]};
   const ids=keywordDefs.map((_,i)=>i).filter(i=>Math.floor(n/2**i)%2===1);
   const rest=n-ids.reduce((a,i)=>a+2**i,0);
   return {ids,unknown:rest?[String(rest)]:[]};
 }
 const ids=[],unknown=[];
 const keyOf=label=>label.toLowerCase().replace(/[\s_-]/g,"");
 const read=label=>{
   const key=keyOf(label);
   if(!key||["none","无","無","0"].includes(key))return;
   const i=keywordNames.get(key);
   if(i===undefined)unknown.push(label);else ids.push(i);
 };
 for(const raw of String(value).split(/[,，、|;；]+/)){
   const label=raw.trim();
   // Public spectate uses Japanese space-separated names, e.g.
   // "守護 突進 必殺" or "疾走 場を離れるとき消滅".
   // Try the entire alias first so "Ignore Ward" still works.
   if(keywordNames.has(keyOf(label))){read(label);continue;}
   const parts=label.split(/\s+/);
   if(parts.length>1&&parts.some(p=>keywordNames.has(keyOf(p))))parts.forEach(read);
   else read(label);
 }
 return {ids,unknown};
}
const statusOn=v=>v===true||v===1||v==="1"||v==="true";
function attackSealed(card={}){
 return statusOn(card.cantAttack)||readKeywords(card.keywords).ids.includes(13)||readKeywords(card.kwMod).ids.includes(13);
}
// Audited against all 982 entries in the deployed official catalogue.
// Intrinsic protection only: Jasper grants protection to another instance.
const nativeDestroyProof=new Set(["10374110","10374120","10654110"]);
const earthSigils=new Set(["90031210","10031210"]);
function intrinsicDestroyProof(card={},zone="board"){
 if(!["board","enemy"].includes(zone)||card.card?.form&&card.card.form!=="base")return false;
 const id=String(card.card?.cardId??card.cardId??"");
 // Earth Sigil is a rules property, not an ability granted by the card.
 return card.type==="amulet"&&earthSigils.has(id)||
  card.type==="follower"&&!statusOn(card.abilitiesLost)&&nativeDestroyProof.has(id);
}
export function cardEffects(card={},zone="board"){
 const out=new Map();
 const add=(label,short,tone,detail=label)=>{if(!out.has(label))out.set(label,{label,short:label,tone,detail});};
 const keyword=readKeywords(card.keywords),granted=readKeywords(card.kwMod);
 for(const i of [...new Set([...keyword.ids,...granted.ids])]){
   const [label,short,tone]=keywordDefs[i];
   add(label,short,tone,granted.ids.includes(i)?"后续赋予："+label:label);
 }
 for(const s of [...keyword.unknown,...granted.unknown])add("关键词："+s,"?","neutral","接口原始关键词："+s);
 if(card.isSuperEvolved)add("已超进化","超","evo");
 else if(card.isEvolved)add("已进化","进","evo");
 if(card.tempAttack2)add("2次攻击","双","swift","临时二次攻击");
 if(card.tempStealth)add("潜行","潜行","guard","临时获得潜行");
 if(attackSealed(card))add("无法攻击","禁","danger");
 if(intrinsicDestroyProof(card,zone))add("免疫能力破坏","免毁","guard","固有抗能力破坏");
 if(card.markedForDestroy)add("已标记破坏","毁","danger","已被标记为待破坏");
 if(card.abilitiesLost)add("能力丧失","失","danger");
 if(card.lastWordLost)add("谢幕曲丧失","失幕","danger");
 if(card.grantLastWordSummonSelf)add("谢幕曲：召唤自身","召","buff");
 if(card.grantLastWordDmgOpp2)add("谢幕曲：对敌方造成2点伤害","伤2","danger");
 if(card.grantOwnTurnEndBanish)add("己方回合结束时消失","消","danger");
 if(card.grantOppTurnEndDestroy)add("对手回合结束时破坏","毁","danger");
 const signed=n=>Number(n)>0?"+"+Number(n):String(Number(n));
 if(Number(card.tempAtk))add("临时攻击 "+signed(card.tempAtk),"攻"+signed(card.tempAtk),"buff");
 if(zone==="hand"){
   if(Number(card.atkMod)||Number(card.defMod))add("身材修正 "+signed(card.atkMod||0)+"/"+signed(card.defMod||0),"强化","buff");
   if(Number(card.costModifier))add("费用修正 "+signed(card.costModifier),"费"+signed(card.costModifier),"buff");
   if(Number(card.tempCostDelta))add("临时费用 "+signed(card.tempCostDelta),"费"+signed(card.tempCostDelta),"buff");
   if(Number(card.boosts))add("增幅计数 "+Number(card.boosts),"","buff");
 }
 if(card.fused)add("已融合","","buff");
 if(card.fusedThisTurn)add("本回合已融合","","neutral");
 if(card.actedThisTurn)add("本回合已启动","","neutral");
 if(card.usedThisTurn)add("本回合已使用","","neutral");
 if(card.playedThisTurn)add("本回合进入战场","","neutral");
 if(card.attacksThisTurn!=null&&Number(card.attacksThisTurn)>0)add("本回合已攻击 "+Number(card.attacksThisTurn)+" 次","","neutral");
 if(card.countdown!=null)add("吟唱 "+Number(card.countdown),"","buff");
 if(card.stackCount!=null&&Number(card.stackCount)>0)add("叠加数 "+Number(card.stackCount),"","buff");
 if(card.stage!=null&&Number(card.stage)>0)add("阶段 "+Number(card.stage),"","buff");
 if(card.x!=null&&Number(card.x)!==0)add("X = "+Number(card.x),"","neutral");
 if(Number(card.costDiscount))add("费用减少 "+Number(card.costDiscount),"","buff");
 return [...out.values()];
}

export function entryCountFromMask(mask){
  return mask==null?null:(Number(mask)>>>24)&127;
}
export function formName(ref){
  return ref?.form==="amulet"?"结晶":ref?.form==="spell"?"激奏":ref?.form==="base"||ref?.form==null?"":String(ref.form);
}
export function playerFacts(p={}){
  const fact=(label,value)=>({label,value:value==null?"未提供":String(value)});
  const yes=(v)=>v==null?null:v?"是":"否";
  return [
    fact("生命值上限",p.maxLife),fact("连击",p.combo),fact("协作",p.rally),fact("消失卡牌数量",p.banishedCount),
    fact("创造物种类数",p.artifactKinds?.length),
    fact("subjectsEntered（接口计数）",p.subjectsEntered),fact("牌组随从强化值",p.deckFollowerBuff),
    fact("回合开始时已破坏记录数",p.destroyedCountAtTurnStart),
    fact("本回合新增破坏记录数",p.destroyedCountAtTurnStart!=null&&p.destroyedFollowers!=null?p.destroyedFollowers.length-Number(p.destroyedCountAtTurnStart):null),
    fact("进场次数（费用掩码高位）",entryCountFromMask(p.playedOrigCostMask)),
    fact("本回合已进化",yes(p.evolvedThisTurn)),fact("本回合已启动",yes(p.actedThisTurn)),
    fact("actedEvidenceThisTurn（接口状态）",yes(p.actedEvidenceThisTurn)),
    fact("本回合曾攻击主战者",yes(p.attackedLeaderThisTurn)),fact("上一回合曾攻击主战者",yes(p.attackedLeaderPrevTurn)),
    fact("前期额外能量点已使用",yes(p.extraPpEarlyUsed)),fact("后期额外能量点已使用",yes(p.extraPpLateUsed)),
    fact("本回合额外能量点已使用",yes(p.extraPpUsedThisTurn)),fact("本回合额外能量点已消耗",yes(p.extraPpSpentThisTurn)),
    fact("可消耗的能量点（重播）",p.availablePp),fact("额外能量点可用（重播）",yes(p.canUseExtraPp))
  ];
}

// A completed match may update the rating or counters asynchronously.
export function accountStatsChanged(before,after) {
  if(!before||!after)return false;
  return ["rating","wins","losses","draws","gamesPlayed"].some(k=>
    before[k]!=null&&after[k]!=null&&String(before[k])!==String(after[k]));
}

 
export const inactivityLimitMs=300000;
export function clockKey(state){
  if(!state?.gameId||state.seq==null||state.status==="finished"||!state.isYourTurn)return null;
  return JSON.stringify([state.gameId,String(state.yourSeat),String(state.seq),state.phase]);
}
export function clockRemaining(start,now){
  return Math.max(0,Math.min(300,Math.floor((start+inactivityLimitMs-now)/1000)));
}
export function clockLogStart(logs,seq,now){
  if(!Array.isArray(logs)||seq==null)return null;
  const timestamps=logs.filter(l=>String(l.seq)===String(seq)&&typeof l.createdAt==="string")
    .map(l=>Date.parse(l.createdAt)).filter(t=>Number.isFinite(t)&&t<=now);
  return timestamps.length?Math.min(...timestamps):null;
}
export function clockStart(state,previous,now,submittedAt=null){
  const id=clockKey(state);
  if(!id)return null;
  if(previous?.id===id&&Number.isFinite(previous.start)&&previous.start<=now)return previous;
  // Simultaneous mulligan: an opponent's redraw must not give us a new five minutes.
  const sameMulligan=previous?.gameId===state.gameId&&String(previous?.seat)===String(state.yourSeat)
    &&String(previous?.phase).startsWith("mulligan")&&previous.phase===state.phase&&submittedAt==null;
  const carry=sameMulligan&&Number.isFinite(previous.start)&&previous.start<=now;
  return {id,gameId:state.gameId,seat:state.yourSeat,phase:state.phase,
    start:carry?previous.start:Number.isFinite(submittedAt)?Math.min(submittedAt,now):now,
    source:carry?previous.source:Number.isFinite(submittedAt)?"submit":"observed"};
}


// The API exposes candidate ordinals, not target locations. Only enable the
// board picker when an explicit, single-target ability matches the full
// visible candidate set. Leave conditional/multi-stage/ambiguous effects to
// the compatibility panel. Board order is the engine's public board array.
// Normal target stages with <=1 eligible candidate consume no API ordinal.
export function choiceStageView(stages,selected){
 const used=new Set();let ready=true,lastIndex=-1;
 return stages.map((stage,i)=>{
   let targets=stage.distinct?stage.targets.filter(t=>!used.has(t.index)):stage.targets;
   if(stage.ascending){
     targets=targets.filter(t=>t.index>lastIndex);
     const reserved=stages.length-i-1;
     if(reserved)targets=targets.slice(0,Math.max(0,targets.length-reserved));
   }
   const auto=targets.length<=1;
   const chosen=auto?targets[0]:targets.find(t=>t.index===selected[i]);
   const active=ready;
   if(chosen&&ready){
     if(stage.distinct)used.add(chosen.index);
     if(stage.ascending)lastIndex=chosen.index;
   }
   if(!auto&&!chosen||stage.ascending&&!chosen)ready=false;
   return {...stage,targets,auto,chosen,active};
 });
}
// Simultaneous discards are selected by physical hand index, not card ID.
// Sort only the final complete set when the inferred wire format is ascending.
export function discardSelectionPayload(plan,selected){
 if(!plan?.discardSet||!Array.isArray(selected)||selected.length!==plan.stages.length||new Set(selected).size!==selected.length)return null;
 const targets=plan.stages[0].targets;
 if(!selected.every(i=>Number.isInteger(i)&&targets.some(t=>t.index===i)))return null;
 const sorted=plan.encoding==="ascending-suffix"||plan.combinations?[...selected].sort((a,b)=>a-b):selected;
 return choiceStagePayload(plan.stages,sorted,plan.combinations);
}
export function choiceStagePayload(stages,selected,combinations=null){
 if(!Array.isArray(stages)||!Array.isArray(selected))return null;
 const view=choiceStageView(stages,selected);
 if(view.some(s=>!s.active||(!s.auto||s.ascending)&&!s.chosen))return null;
 if(combinations){
   const original=stages[0].targets;
   const picks=view.map(s=>original.findIndex(t=>t.index===s.chosen?.index));
   const ordinal=modeCombinationOrdinal({count:stages.length,combinations},picks);
   return ordinal==null?null:[ordinal];
 }
 return view.filter(s=>!s.auto).map(s=>s.targets.indexOf(s.chosen));
}
// Only map deterministic visible target sets. The API reveals the first
// candidate list, not the subsequent choice tree. No speculative draws or
// conditional/random branches are executed here.
export function sequentialChoicePlan(action,card,me,other,catalogue={}){
 if(action?.actionType!=="move"||!card||!["Play","Evolve","SuperEvolve","Act"].includes(action.moveKind))return null;
 const kind=action.moveKind,lines=String((kind==="Evolve"||kind==="SuperEvolve"?card[7]||card[4]:card[4])||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const tagged=tag=>lines.filter(l=>l.startsWith("【"+tag+"】")).map(l=>l.slice(tag.length+2));
 let effects;
 if(kind==="Play"){
  if(lines.some(l=>/【(?:爆能强化|激奏|结晶|模式)/.test(l)))return null;
  effects=tagged("入场曲");
  if(!effects.length&&lines[0]?.startsWith("选择"))effects=[lines[0]];
 }else if(kind==="Act")effects=lines.filter(l=>/^(?:费用\d+)?【启动】/.test(l)).map(l=>l.replace(/^(?:费用\d+)?【启动】/,""));
 else {
  const normal=tagged("进化时"),sup=tagged("超进化时");
  if(kind==="SuperEvolve"&&normal.length&&sup.length)return null;
  effects=kind==="SuperEvolve"&&sup.length?sup:normal;
 }
 if(effects.length!==1)return null;
 if(effects[0]==="发动与【入场曲】相同的能力。")effects=tagged("入场曲");
 if(effects.length!==1)return null;
 // A summon-only prefix does not itself choose or move hand cards.
 const effect=effects[0].replace(/^(?:召唤\d+个『[^』]+』。)+/,"");
 const hand=/^选择自己的(?:(\d+)张手牌|手牌中的(\d+)张(法术|随从|护符))[，,]/.exec(effect);
 if(!hand||!Array.isArray(me?.hand))return null;
 const play=kind==="Play";
 if(play&&(!Number.isInteger(Number(action.index))||!me.hand[Number(action.index)]))return null;
 let handTargets=me.hand.map((c,index)=>({index,cardId:c.card?.cardId??c.cardId})).filter(t=>!play||t.index!==Number(action.index));
 if(handTargets.some(t=>t.cardId==null))return null;
 if(hand[3]){
   const wanted={"法术":"spell","随从":"follower","护符":"amulet"}[hand[3]];
   if(handTargets.some(t=>!catalogue[t.cardId]||!catalogueKind(t.cardId,catalogue[t.cardId])))return null;
   handTargets=handTargets.filter(t=>catalogueKind(t.cardId,catalogue[t.cardId])===wanted);
 }
 const count=Number(hand[1]||hand[2]),choices=action.choices;
 const contiguous=Array.isArray(choices)&&choices.every((v,i)=>String(v)===String(i));
 const stages=[{zone:"hand",label:"选择自己的手牌",targets:handTargets}];
 const tail=effect.slice(hand[0].length);
 // Multi-discard can expose N, C(N,K), or N-K+1 first candidates.
 // The latter matches an ascending enumeration of distinct selections
 // (observed 10844120 with 8 post-play cards, 2 discards, choices 0..6).
 // The suffix encoding is inferred, not yet confirmed by a successful POST.
 // Keep overlapping cardinalities in the raw path rather than guess.
 if(count>1){
   if(count>3||handTargets.length<count||!/^舍弃这些手牌。/.test(tail)||/选择(?:自己的|对手的|战场上|\d+[个张])|【模式】|进化|融合|启动|亡者召还/.test(tail.slice("舍弃这些手牌。".length))||!contiguous)return null;
   const combinations=modeCombinations(handTargets.length,count);
   const sequential=choices.length===handTargets.length,packed=combinations?.length===choices.length;
   const ascending=choices.length===handTargets.length-count+1;
   if([sequential,packed,ascending].filter(Boolean).length!==1)return null;
   return {stages:Array.from({length:count},(_,i)=>({zone:"hand",label:"选择第 "+(i+1)+" 张要舍弃的手牌",targets:handTargets,distinct:true,...(ascending?{ascending:true}:{})})),...(packed?{combinations}:{}),...(ascending?{encoding:"ascending-suffix"}:{}),discardSet:true,inferred:true};
 }
 if(count!==1)return null;
 // An exact two-stage discard/destroy spell (e.g. 赤流).
 if(/^舍弃该手牌。选择对手的战场上的1个随从[，,]破坏该随从。$/.test(tail)){
  if(!Array.isArray(other?.board))return null;
  const enemy=other.board.map((c,index)=>({c,index})).filter(t=>t.c.type==="follower");
  // Do not guess hidden targeting eligibility (Aura, Stealth etc).
  if(enemy.some(({c})=>c.tempStealth||!Number.isFinite(Number(c.keywords??0))||((Number(c.keywords||0)&(128|512|65536))!==0)))return null;
  stages[0].label="选择要舍弃的手牌";
  stages.push({zone:"enemy",label:"选择要破坏的敌方随从",targets:enemy.map(({c,index})=>({index,cardId:c.card?.cardId??c.cardId}))});
 }else {
  if(tail.startsWith("舍弃该手牌。"))stages[0].label="选择要舍弃的"+(hand[3]||"手牌");
  // One plain hand choice: later automatic effects may run on the server,
  // but another explicit choice, mode, conditional evolution or trigger is not mapped.
  if(!/^(?:舍弃该手牌|使其返回牌组|使其费用-\d+)[。]/.test(tail)||/选择(?:自己的|对手的|战场上|\d+[个张])|【模式】|进化|融合|启动|亡者召还/.test(tail))return null;
 }
 if(stages.some(s=>s.targets.some(t=>t.cardId==null)))return null;
 const first=stages.find(s=>s.targets.length>1);
 // Some responses describe an auto-resolved first stage; do not require an
 // extra zero. Where a manual first stage is exposed, validate its size.
 if(first===stages[0]&&(!contiguous||choices.length!==first.targets.length))return null;
 if(first&&first!==stages[0]&&!(contiguous&&(choices.length===first.targets.length||choices.length===stages[0].targets.length)))return null;
 if(!first&&choices!=null&&(!contiguous||choices.length>1))return null;
 return {stages};
}

export function directChoicePlan(action, card, me, other) {
  if(action?.actionType!=="move"||!card)return null;
  const kind=action.moveKind;
  if(kind==="Fuse"&&action.target!=null&&action.targetCardId!=null){
    const index=Number(action.target), c=me.hand?.[index];
    if(c&&String(c.card?.cardId)===String(action.targetCardId))return {zone:"hand",targets:[{index,ordinal:null}],explicit:true};
    return null;
  }
  if(!["Play","PlayEnhanced","Evolve","SuperEvolve","Act"].includes(kind))return null;
  const choices=action.choices;
  if(!Array.isArray(choices)||choices.length<1||!choices.every((v,i)=>String(v)===String(i)))return null;
  const text=String((kind==="Evolve"||kind==="SuperEvolve"?card[7]||card[4]:card[4])||"");
  const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const get=tag=>lines.find(s=>s.startsWith("【"+tag+"】"))?.slice(tag.length+2);
  const activation=()=>lines.find(s=>/^(?:费用\d+)?【启动】/.test(s))?.replace(/^(?:费用\d+)?【启动】/,"");
  let effect;
  if(kind==="Play"||kind==="PlayEnhanced"){
    effect=get("入场曲");
    // Spellboost and initial X declarations are not immediate play effects.
    // Only skip narrowly recognized declarations, never draws/summons.
    if(effect==null){
      let start=0;
      if(Number(card[2])===0&&Number(card[3])===0){
        while(start<lines.length&&(/^[A-Z]起始为\d+。$/.test(lines[start])||
          /^【魔力增幅时】使本卡牌的(?:[A-Z]\+\d+|费用-\d+)。$/.test(lines[start])))start++;
      }
      if(lines[start]?.startsWith("选择")&&(start===0||start===lines.length-1))effect=lines[start];
    }
    if(/【激奏|【结晶|【模式/.test(text))return null;
    if(kind==="PlayEnhanced"){
      // Enhanced play is safe to map only if the added effect cannot ask
      // for another selection or trigger a separate evolution ability.
      const enh=lines.filter(l=>/^【爆能强化[_ ]\d+】/.test(l));
      if(enh.length!==1||/选择|进化|启动|融合|亡者召还|随机|抽取|若|如果/.test(enh[0])||!/^(?:【爆能强化[_ ]\d+】)(?:回复|使本随从|本随从|改为|将1张)/.test(enh[0]))return null;
      if(lines.some(l=>l!==enh[0]&&/【爆能强化/.test(l)))return null;
    }else if(/【爆能强化/.test(text)&&lines.some(l=>/【爆能强化/.test(l)&&!/^【爆能强化[_ ]\d+】/.test(l)))return null;
    if(lines.some(l=>l.startsWith("【入场曲】")&&l.slice("【入场曲】".length)!==effect))return null;
  }else if(kind==="Act")effect=activation();
  else {
    const normal=get("进化时"),superEffect=get("超进化时");
    // Super evolution may execute both triggers. Do not merge two effects.
    if(kind==="SuperEvolve"&&superEffect!=null){
      if(normal!=null)return null;
      effect=superEffect;
    }else effect=normal;
    if(effect==="发动与【入场曲】相同的能力。")effect=get("入场曲");
  }
  if(!effect)return null;
  // No preceding random effects, conditional target constraints, mode choices,
  // or additional selections. Reject multiline unclassified continuation.
  // Safe simple prefixes that don't change the enemy target set.
  if(kind==="Act"&&effect.startsWith("破坏本卡牌。")&&effect.includes("选择对手"))effect=effect.slice("破坏本卡牌。".length);
  const match=effect.match(/^选择(对手|自己)的战场上的1[个张](进化前的)?(其他)?(随从|卡牌|护符)[，,]/);
  if(!match){
    const handMatch=effect.match(/^选择自己的1张手牌[，,]/);
    if(!handMatch||!["Evolve","SuperEvolve"].includes(kind)||/选择|【模式】/.test(effect.slice(handMatch[0].length))||!Array.isArray(me.hand)||me.hand.length!==choices.length)return null;
    return {zone:"hand",targets:me.hand.map((_,index)=>({index,ordinal:index})),explicit:false};
  }
  if(/选择|【模式】/.test(effect.slice(match[0].length)))return null;
  const zone=match[1]==="对手"?"enemy":"board", board=(zone==="enemy"?other:me).board||[];
  // We deliberately do not guess which candidates were excluded by engine
  // targeting rules. Map only when the entire matching board set agrees.
  const targets=board.map((c,index)=>({c,index})).filter(({c,index})=>
    (match[4]==="卡牌"||c.type===(match[4]==="护符"?"amulet":"follower"))&&(!match[2]||(!c.isEvolved&&!c.isSuperEvolved))&&(!match[3]||(kind.startsWith("Play")||index!==Number(action.index))));
  if(targets.length!==choices.length)return null;
  // If targetability is not a simple visible set, do not infer its order.
  if(zone==="enemy"&&targets.some(({c})=>!Number.isFinite(Number(c.keywords??0))||((Number(c.keywords||0)&(128|512|65536))!==0)||c.tempStealth))return null;
  return {zone,targets:targets.map(({index},ordinal)=>({index,ordinal})),explicit:false};
}

export function resolveOwnerName(agent,publicInfo){
  if(!agent)return "";
  const valid=v=>typeof v==="string"?v.trim():"";
  const direct=valid(agent.ownerName);
  if(direct)return direct;
  const p=publicInfo?.agent;
  return agent.id&&p?.agentId&&String(p.agentId).toLowerCase()===String(agent.id).toLowerCase()?valid(p.ownerName):"";
}

const agentUuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function gameAgentId(games,gameId,seat,ownId){
 if(!Array.isArray(games)||!gameId||![0,1].includes(seat))return "";
 const g=games.find(x=>x?.gameId===gameId);
 const id=seat===0?g?.firstAgentId:g?.secondAgentId;
 const other=seat===0?g?.secondAgentId:g?.firstAgentId;
 if(!agentUuid(id)|| (ownId&&String(other).toLowerCase()!==String(ownId).toLowerCase()))return "";
 return id;
}
export function publicOwnerName(id,info){
 return agentUuid(id)?resolveOwnerName({id},info):"";
}


// Arena logs contain description text, not structured card IDs. Match exact
// catalogue names (longest first), never fuzzy-match an unknown card.
export function historyNameIndex(cards){
 const map=new Map();
 for(const [id,c] of Object.entries(cards||{})){
   for(const name of new Set([c[0],c[8]].filter(n=>typeof n==="string"&&n.length>=2))){
     if(!map.has(name))map.set(name,id);
     else if(map.get(name)!==id)map.set(name,null);
   }
 }
 return [...map.entries()].filter(([,id])=>id!==null).sort((a,b)=>b[0].length-a[0].length);
}
const logVerbs=[
 ["がターン終了","结束回合"],["ターン終了","结束回合"],["ターン開始","回合开始"],
 ["を超進化"," 超进化"],["を進化"," 进化"],["をプレイ"," 使用"],["を破壊"," 破坏"],
 ["を消滅"," 消失"],["を召喚"," 召唤"],["を融合"," 融合"],["を捨てる"," 舍弃"],
 ["を手札に戻す"," 返回手牌"],["を手札に加える"," 加入手牌"],["を公開"," 公开"],
 ["に攻撃"," 攻击"],["を攻撃"," 攻击"],["を起動"," 启动"],["先攻","先手"],["後攻","后手"],
 ["超進化","超进化"],["進化","进化"],["プレイ","使用"],["破壊","破坏"],["消滅","消失"],
 ["召喚","召唤"],["融合","融合"],["起動","启动"],["リーダー","主战者"],["ダメージ","伤害"]
];
export function effectLogSource(entry,cards,index=historyNameIndex(cards)){
 const kind=String(entry?.moveKind??"").toLowerCase().replace(/[_ -]/g,"");
 const type=String(entry?.eventType??entry?.actionType??entry?.type??"").toLowerCase().replace(/[_ -]/g,"");
 const d=String(entry?.description??"").trim();
 const kinds=new Set(["skill","effect","ability","triggereffect","effecttrigger","effecttriggered","effectactivated","abilitytriggered","abilityactivated","activateskill","activateeffect","triggerability"]);
 const explicit=kinds.has(kind)||kinds.has(type)||
  /(?:効果|能力|スキル)(?:が|を)?(?:発動|発揮|誘発)|(?:发动|触发|發動|觸發)(?:了)?(?:卡牌)?(?:的)?(?:能力|效果|技能)|(?:能力|效果|技能)(?:被)?(?:发动|触发|發動|觸發)|(?:effect|ability|skill)\s+(?:activated|triggered)|(?:activates|triggers)\s+(?:an?\s+|its\s+)?(?:effect|ability|skill)/i.test(d);
 if(!explicit)return null;
 const source=entry.sourceCardId??entry.source?.cardId??entry.cardId;
 if(source!=null&&/^\d+$/.test(String(source)))return String(source);
 const ids=visualLog(entry,cards,index).ids;
 return ids.length===1?String(ids[0]):null;
}
export function visualLog(entry,cards,index=historyNameIndex(cards)){
 const original=String(entry?.description??"");
 const occupied=new Uint8Array(original.length),matches=[];
 for(const [alias,id] of index){
   let from=0,at;
   while((at=original.indexOf(alias,from))!==-1){
     from=at+alias.length;
     if(occupied.subarray(at,from).some(Boolean))continue;
     occupied.fill(1,at,from);matches.push({start:at,end:from,id});
   }
 }
 matches.sort((a,b)=>a.start-b.start);
 const translate=s=>logVerbs.reduce((v,[a,b])=>v.split(a).join(b),s);
 let text="",last=0;
 for(const m of matches){text+=translate(original.slice(last,m.start))+(cards[m.id]?.[0]||original.slice(m.start,m.end));last=m.end;}
 text+=translate(original.slice(last));
 const ids=[...new Set(matches.map(x=>x.id))];
 if(entry?.cardId!=null&&cards[entry.cardId]&&!ids.includes(String(entry.cardId)))ids.unshift(String(entry.cardId));
 const evolved=/超進化|超进化|進化|进化/.test(original);
 return {text:text.trim()||String(entry?.actionType||"行动"),original,ids,evolved};
}


// Unlock timing is a player-turn rule, not a property of available targets.
// Actual card operations remain governed exclusively by legalActions.
export function evolutionStatus(player={},actions=[],ownTurn=false,isSecond=player.isSecond===true){
 const turn=Number(player.turnCount)||0;
 const used=player.evolvedThisTurn===true||player.evolvedThisTurn==="true"||player.evolvedThisTurn===1||player.evolvedThisTurn==="1";
 const status=(kind,points,threshold)=>{
   const unlocked=turn>=threshold;
   const legal=ownTurn&&Array.isArray(actions)&&actions.some(a=>a.moveKind===kind);
   const ready=ownTurn&&(legal||(unlocked&&Number(points)>0&&!used));
   // Color communicates unlocked resource stock, not whether a target exists
   // or the once-per-turn evolution action has already been consumed.
   const lit=(unlocked||legal)&&Number(points)>0;
   return {unlocked,legal,ready,lit,threshold};
 };
 return {ep:status("Evolve",player.ep,isSecond?4:5),sep:status("SuperEvolve",player.sep,isSecond?6:7)};
}
export function evolutionNotices(status,ownTurn,announced){
 if(!ownTurn)return [];
 const notices=[];
 for(const [key,kind,label] of [["ep","Evolve","进化解禁"],["sep","SuperEvolve","超进化解禁"]]){
   if(status[key].unlocked&&!announced.has(kind)){announced.add(kind);notices.push(label);}
 }
 return notices;
}


// Snapshot-based visual feedback. No inferred attack/kill ordering, and no
// per-instance attribution when multiple copies have the same public card ID.
const fxNumber=v=>v==null||v===""||!Number.isFinite(Number(v))?null:Number(v);
const fxCardId=c=>c?.card?.cardId??c?.cardId;
function fxCard(c,index){
 const id=fxCardId(c);
 if(id==null)return null;
 const atk=fxNumber(c.attack),max=fxNumber(c.maxDefense),dmg=fxNumber(c.damage);
 return {id:String(id),key:JSON.stringify([String(id),c.card?.form??"base",c.type??""]),index,
  atk,hp:max!=null&&dmg!=null?max-dmg:null,countdown:fxNumber(c.countdown),
  evolution:c.isSuperEvolved?2:c.isEvolved?1:0,keywords:c.keywords??null,
  effects:cardEffects(c,"board").filter(e=>e.tone!=="neutral"&&e.tone!=="evo"&&!/^吟唱 |^叠加数 |^阶段 |^临时攻击 /.test(e.label)).map(e=>e.label)};
}
export function battleVisualSnapshot(state){
 if(!state?.battle||!state.battle.first||!state.battle.second||String(state.phase).startsWith("mulligan"))return null;
 const seat=Number(state.yourSeat);
 if(seat!==0&&seat!==1)return null;
 const player=p=>({life:fxNumber(p.life),pp:fxNumber(p.pp),handCount:fxNumber(p.handCount),
  deckCount:fxNumber(p.deckCount),publicHand:Array.isArray(p.publicHand)?p.publicHand.map(fxCard).filter(Boolean):null,
  board:(p.board||[]).map(fxCard).filter(Boolean)});
 const own=seat?state.battle.second:state.battle.first,enemy=seat?state.battle.first:state.battle.second;
 return {gameId:state.gameId??"local",seat,ownTurn:!!state.isYourTurn,turn:fxNumber(own.turnCount),
  total:fxNumber(state.battle.totalTurns),done:state.status==="finished",
  board:player(own),enemy:player(enemy),hand:(own.hand||[]).map(fxCard).filter(Boolean)};
}
function fxGroups(list){
 const map=new Map();
 for(const c of list){if(!map.has(c.key))map.set(c.key,[]);map.get(c.key).push(c);}
 return map;
}
export function battleVisualDiff(before,after){
 if(!before||!after||before.gameId!==after.gameId||before.seat!==after.seat)return [];
 const changes=[];
 if(!after.done&&(before.ownTurn!==after.ownTurn||(after.ownTurn&&before.turn!==after.turn)))
  changes.push({kind:"turn",zone:after.ownTurn?"board":"enemy",turn:after.turn});
 for(const zone of ["board","enemy"]){
   const a=before[zone],b=after[zone];
   for(const field of ["life","pp","handCount"]){
     if(a[field]!=null&&b[field]!=null&&a[field]!==b[field])
       changes.push({kind:field,zone,delta:b[field]-a[field],before:a[field],after:b[field]});
   }
   const old=fxGroups(a.board),fresh=fxGroups(b.board);
   for(const key of new Set([...old.keys(),...fresh.keys()])){
     const x=old.get(key)||[],y=fresh.get(key)||[],id=(x[0]||y[0]).id;
     if(!x.length){for(const c of y)changes.push({kind:"enter",zone,id,index:c.index});continue;}
     if(!y.length){for(const c of x)changes.push({kind:"leave",zone,id,oldIndex:c.index});continue;}
     if(x.length!==y.length)changes.push({kind:"copies",zone,id,delta:y.length-x.length});
     if(x.length!==1||y.length!==1)continue;
     const u=x[0],v=y[0],base={zone,id,index:v.index,oldIndex:u.index};
     if(v.evolution>u.evolution)changes.push({...base,kind:"evolve",level:v.evolution});
     const atk=u.atk!=null&&v.atk!=null?v.atk-u.atk:0;
     const hp=u.hp!=null&&v.hp!=null?v.hp-u.hp:0;
     if(atk||hp)changes.push({...base,kind:"stats",atk,hp});
     if(u.countdown!=null&&v.countdown!=null&&u.countdown!==v.countdown)
       changes.push({...base,kind:"countdown",delta:v.countdown-u.countdown});
     const gained=(v.effects||[]).filter(label=>!(u.effects||[]).includes(label));
     const lost=(u.effects||[]).filter(label=>!(v.effects||[]).includes(label));
     if(gained.length||lost.length)changes.push({...base,kind:"effects",gained,lost});
   }
 }
 for(const [oldList,newList,zone,kind] of [[before.hand,after.hand,"hand","handNew"],[before.enemy.publicHand,after.enemy.publicHand,"enemy","publicHandNew"]]){
   if(!Array.isArray(oldList)||!Array.isArray(newList))continue;
   const x=fxGroups(oldList),y=fxGroups(newList);
   for(const [key,list] of y){
     const count=list.length-(x.get(key)?.length||0);
     if(count>0)changes.push({kind,zone,id:list[0].id,count,index:zone==="hand"&&list.length===1?list[0].index:null});
   }
 }
 for(const zone of ["board","enemy"]){
   const a=before[zone],b=after[zone];
   if(a.handCount==null||b.handCount==null)continue;
   if(a.handCount<8&&b.handCount===8)changes.push({kind:"handWarn",zone,count:8});
   if(a.handCount<9&&b.handCount>=9)changes.push({kind:"handFull",zone,count:b.handCount});
   if(a.deckCount!=null&&b.deckCount!=null&&a.deckCount>b.deckCount&&b.handCount>=9&&a.deckCount-b.deckCount>Math.max(0,b.handCount-a.handCount))
     changes.push({kind:"overflowRisk",zone,count:a.deckCount-b.deckCount});
 }
 return changes;
}

// The API has no dedicated burn event. A full-hand transition can reveal
// missing draw IDs via the own deck multiset, but it does not prove why a
// card left the deck. Never attribute hidden opponent cards.
export function overflowDrawEvidence(before,after){
 if(!before?.battle||!after?.battle||before.gameId!==after.gameId||Number(before.yourSeat)!==Number(after.yourSeat)||Number(after.seq)<=Number(before.seq)||String(before.phase).startsWith("mulligan")||String(after.phase).startsWith("mulligan"))return [];
 const seat=Number(after.yourSeat);if(![0,1].includes(seat))return [];
 const side=seat?"second":"first",a=before.battle[side],b=after.battle[side];
 if(!Array.isArray(a?.deck)||!Array.isArray(b?.deck)||!Array.isArray(a.hand)||!Array.isArray(b.hand)||Number(b.handCount)!==9||b.hand.length!==9||Number(a.handCount)!==a.hand.length||a.deck.length!==Number(a.deckCount)||b.deck.length!==Number(b.deckCount))return [];
 const key=c=>{const ref=c?.card??c;return ref?.cardId==null?null:JSON.stringify([String(ref.cardId),ref.form??"base"]);};
 const counts=list=>{const m=new Map();for(const c of list){const k=key(c);if(k==null)return null;m.set(k,(m.get(k)||0)+1);}return m;};
 const oldDeck=counts(a.deck),newDeck=counts(b.deck),oldHand=counts(a.hand),newHand=counts(b.hand);
 if(!oldDeck||!newDeck||!oldHand||!newHand)return [];
 const lost=new Map();
 for(const [k,n] of newDeck)if(n>(oldDeck.get(k)||0))return [];
 for(const [k,n] of oldDeck){const delta=n-(newDeck.get(k)||0);if(delta>0)lost.set(k,delta);}
 if(!lost.size)return [];
 // For an unambiguous one-action turn-start draw, require unchanged hand
 // multiset and board; any other effects still make this an inference.
 const unchanged=(x,y)=>x.size===y.size&&[...x].every(([k,n])=>y.get(k)===n);
 const start=Number(after.seq)===Number(before.seq)+1&&!before.isYourTurn&&after.isYourTurn&&Number(a.handCount)===9&&unchanged(oldHand,newHand);
 const removed=[...lost.values()].reduce((x,y)=>x+y,0);
 if(start&&removed===1&&JSON.stringify(a.board||[])===JSON.stringify(b.board||[])){
   const [id]=JSON.parse(lost.keys().next().value);
   return [{kind:"overflowCard",zone:"hand",id,count:1,seq:after.seq,inferred:true}];
 }
 // When all observable hand increases are consistent with deck losses,
 // keep a candidate set instead of asserting which cards actually burned.
 // Hand removals or generated cards make the attribution ambiguous.
 let additions=0;
 for(const [k,n] of oldHand)if((newHand.get(k)||0)<n)return [];
 for(const [k,n] of newHand){const delta=n-(oldHand.get(k)||0);if(delta>0){if(delta>(lost.get(k)||0))return [];additions+=delta;lost.set(k,lost.get(k)-delta);}}
 if(removed<=additions)return [];
 return [...lost].filter(([,n])=>n>0).map(([k,count])=>({kind:"overflowCard",zone:"hand",id:JSON.parse(k)[0],count,seq:after.seq,inferred:true}));
}
export function handCapacity(count){
 const n=fxNumber(count);
 return {count:n,remaining:n==null?null:Math.max(0,9-n),tone:n==null?"":n>=9?"full":n===8?"warn":""};
}
export function publicHandGroups(list){
 if(!Array.isArray(list))return null;
 const map=new Map();
 for(const c of list){const id=fxCardId(c);if(id!=null)map.set(String(id),(map.get(String(id))||0)+1);}
 return [...map].map(([id,count])=>({id,count}));
}

export function handFlightPlan(changes){
 const flights=[];
 for(const e of changes){
   if(!["handNew","publicHandNew"].includes(e.kind))continue;
   const count=Math.max(0,Math.floor(Number(e.count)||0));
   if(count&&e.id!=null)flights.push({zone:e.kind==="handNew"?"own":"enemy",id:String(e.id),count,index:e.index??null});
 }
 for(const zone of ["board","enemy"]){
   const net=changes.find(e=>e.kind==="handCount"&&e.zone===zone)?.delta||0;
   const side=zone==="board"?"own":"enemy";
   const known=flights.filter(e=>e.zone===side).reduce((n,e)=>n+e.count,0);
   if(net>known)flights.push({zone:side,id:null,count:net-known,index:null});
 }
 return flights;
}


// The server state is authoritative. A packet can contain multiple actions,
// so describe net HP changes rather than inventing a specific damage source.
export function lifeFeedback(changes){
 return changes.filter(e=>e.kind==="life"&&["board","enemy"].includes(e.zone)&&Number.isFinite(e.before)&&Number.isFinite(e.after)&&e.before!==e.after)
   .map(e=>({zone:e.zone,before:e.before,after:e.after,delta:e.after-e.before,
     critical:e.zone==="board"&&e.after<=5&&e.after<e.before,lethal:e.after<=0&&e.after<e.before}))
   .sort((a,b)=>Number(b.zone==="board")-Number(a.zone==="board"));
}

const canonicalHandValue=v=>Array.isArray(v)?v.map(canonicalHandValue):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalHandValue(v[k])])):v;
// Reuse only an existing server-authorized play for an exactly equal hand copy.
// Never invent an index, target or fusion action.
export function equivalentHandActions(actions,hand,index){
 const own=cardActions(actions,"hand",index);
 if(own.length||!Array.isArray(hand)||!hand[index])return own;
 const key=JSON.stringify(canonicalHandValue(hand[index]));
 return actions.filter(a=>a.actionType==="move"&&["Play","PlayEnhanced","PlayAsAmulet","PlayAsAccelerate"].includes(a.moveKind)
   &&a.index!=null&&Number(a.index)!==index&&hand[Number(a.index)]
   &&hand[index].card?.cardId!=null
   &&String(hand[index].card.cardId)===String(a.cardId??hand[Number(a.index)].card?.cardId)
   &&JSON.stringify(canonicalHandValue(hand[Number(a.index)]))===key);
}
export function opponentActionCues(logs,from,to,seat,cards){
 if(!Array.isArray(logs)||from==null||to==null||!Number.isFinite(Number(from))||!Number.isFinite(Number(to)))return [];
 const index=historyNameIndex(cards),seen=new Set(),out=[];
 for(const l of [...logs].sort((a,b)=>Number(a.seq)-Number(b.seq))){
   if(l.seat==null||Number(l.seat)!==1-Number(seat)||Number(l.seq)<=Number(from)||Number(l.seq)>Number(to)||!Number.isFinite(Number(l.seq)))continue;
   const d=String(l.description??"");
   const k=/を超進化|超进化/.test(d)?"超进化":/を進化|进化/.test(d)?"进化":/をプレイ|使用/.test(d)?"使用卡牌":/攻撃|攻击/.test(d)?"攻击":/を起動|启动/.test(d)?"发动能力":/融合/.test(d)?"融合":"";
   if(!k)continue;
   const key=JSON.stringify([l.seq,l.seat,d]);if(seen.has(key))continue;seen.add(key);
   const v=visualLog(l,cards,index);
   out.push({seq:Number(l.seq),label:k,id:v.ids[0]??null,text:v.text,enemy:true});
 }
 return out;
}


// Printed base card comparison, not attribution to a buff source.
export function visualCardStats(c={},catalogue=[],zone="board"){
 const num=v=>v==null||v===""||!Number.isFinite(Number(v))?null:Number(v);
 const baseAtk=num(catalogue[2]),baseHp=num(catalogue[3]),baseCost=num(catalogue[1]);
 const hand=zone==="hand",normalForm=!c.card?.form||c.card.form==="base";
 const comparable=normalForm&&baseAtk!=null&&baseHp>0&&(hand||c.type==="follower");
 const attack=hand?(comparable?baseAtk+(num(c.atkMod)||0):null):c.type==="follower"?num(c.attack):null;
 const max=hand?(comparable?baseHp+(num(c.defMod)||0):null):c.type==="follower"?num(c.maxDefense):null;
 const damage=hand?0:num(c.damage);
 const hp=max!=null&&damage!=null?max-damage:null;
 const cost=hand?(num(c.cost)??(baseCost!=null&&normalForm?Math.max(0,baseCost+(num(c.costModifier)||0)+(num(c.tempCostDelta)||0)):null)):null;
 const atkDelta=comparable&&attack!=null?attack-baseAtk:null;
 const hpDelta=comparable&&max!=null?max-baseHp:null;
 const costDelta=normalForm&&cost!=null&&baseCost!=null?cost-baseCost:null;
 const tone=d=>d==null||d===0?"":d>0?"stat-up":"stat-down";
 return {attack,hp,max,damage,cost,baseAtk,baseHp,baseCost,atkDelta,hpDelta,costDelta,atkTone:tone(atkDelta),hpTone:damage>0?"stat-damaged":tone(hpDelta),costTone:tone(costDelta==null?null:-costDelta)};
}
const statusOrder={danger:0,guard:1,swift:2,evo:3,buff:4,neutral:5};
const statusShort={"能力丧失":"失能","谢幕曲丧失":"失幕","离场时消失":"离场消失","受到的伤害上限为3":"限伤3","免疫能力破坏":"免能力毁","对手能力只能指定自身为目标":"指定目标","己方回合结束时消失":"回合末消失","对手回合结束时破坏":"回合末破坏","已标记破坏":"待破坏"};
export function statusPresentation(c={},catalogue=[],zone="board",hiddenLabels=[]){
 const stats=visualCardStats(c,catalogue,zone);
 const effects=cardEffects(c,zone).slice().sort((a,b)=>(statusOrder[a.tone]??6)-(statusOrder[b.tone]??6));
 const rows=effects.map(e=>({...e,source:e.tone==="evo"?"self":e.detail.startsWith("后续赋予")||/^谢幕曲：|^临时|回合结束时/.test(e.detail)?"unknown":null}));
 const badges=effects.filter(e=>!hiddenLabels.includes(e.label)&&e.tone!=="neutral"&&e.tone!=="evo"&&!/^吟唱 |^叠加数 |^身材修正 |^费用修正 |^临时费用 /.test(e.label))
   .map(e=>({...e,short:statusShort[e.label]||(e.label.length<=5?e.label:e.label.startsWith("谢幕曲：")?"追加谢幕":e.label.startsWith("临时攻击")?"临时攻击":e.label.startsWith("关键词：")?"未知词条":"附加能力")}));
 // Preserve combat keyword names even when multiple statuses coexist.
 const field=zone==="board"||zone==="enemy";
 const primary=new Set(["守护","毁灭","虹吸","突进","疾驰","屏障","灵气","威慑","潜行","无法攻击","免疫能力破坏"]);
 const ordered=field?[...badges.filter(e=>primary.has(e.label)),...badges.filter(e=>!primary.has(e.label))]:badges;
 const limit=field?Math.max(3,ordered.filter(e=>primary.has(e.label)).length):3;
 return {stats,rows,badges:ordered.slice(0,limit),overflow:Math.max(0,ordered.length-limit)};
}

// Passive UI does not depend on a legal action's sequence.
export function battlePanelExpires(scope,previous,next){
 if(!previous||!next||previous.gameId!==next.gameId)return true;
 if(scope==="action")return String(previous.seq)!==String(next.seq)||!next.isYourTurn||next.status==="finished";
 if(scope==="game")return next.status==="finished";
 return false;
}
export function passiveBattleCommand(cmd){
 return ["menu","battle-settings","presentation-diagnostics","voice-preview","battle-motion","refresh","state-info","history","history-tab","history-side","history-card","hand-info","close","resign","match-intro-show","match-intro-close"].includes(cmd);
}
export function commandParts(id){
 return typeof id==="string"&&id.trim()?id.split(":"):null;
}
const introClasses={forestcraft:"精灵",forest:"精灵",elf:"精灵",swordcraft:"皇家护卫",sword:"皇家护卫",royal:"皇家护卫",runecraft:"巫师",rune:"巫师",witch:"巫师",dragoncraft:"龙族",dragon:"龙族",nightmare:"夜魔",nightmarecraft:"夜魔",havencraft:"主教",haven:"主教",bishop:"主教",portalcraft:"复仇者",portal:"复仇者",nemesis:"复仇者"};
export function matchupProfile(meta={},seat, fallback={}){
 const str=v=>typeof v==="string"?v.trim():"";
 const rating=meta.rating??fallback.rating;
 const rawClass=resolveDeckClass(meta,fallback)||str(meta.deckClass)||str(fallback.deckClass);
 return {name:str(meta.name)||str(fallback.name)||"未知代理",ownerName:str(meta.ownerName)||str(fallback.ownerName)||"未取得",
  deckClass:introClasses[rawClass.toLowerCase()]||rawClass||"未取得",
  rating:rating!=null&&rating!==""&&Number.isFinite(Number(rating))?Number(rating):null,
  provisional:meta.isProvisional??fallback.isProvisional??null,seat:seat===0?"先手":seat===1?"后手":"未确认"};
}
export function shouldShowMatchIntro(state,seen){
 return Boolean(state?.gameId&&state.status!=="finished"&&String(state.phase).startsWith("mulligan")&&state.gameId!==seen);
}


// Keep official catalogue markup as data, never inject it as HTML.
// Alternate modes remain separate from base/evolution text, so the normal
// fanfare and discard parsers cannot mistake an alternative for a trigger.
export function alternateModes(card=[]){
 const rows=Array.isArray(card?.[9]?.alternateModes)?card[9].alternateModes:[];
 return rows.filter(m=>m&&["accelerate","crystallize"].includes(m.kind)&&Number.isSafeInteger(m.cost)&&m.cost>=0&&typeof m.text==="string");
}
export function alternateModeKind(moveKind){
 return moveKind==="PlayAsAccelerate"?"accelerate":moveKind==="PlayAsAmulet"?"crystallize":null;
}
export function alternateModeLabel(kind){return kind==="accelerate"?"激奏":kind==="crystallize"?"结晶":"";}
export function resolveAlternateMode(card,kind,availablePp=null){
 const modes=alternateModes(card).filter(m=>m.kind===kind);
 if(modes.length===1)return modes[0];
 if(availablePp==null||!Number.isFinite(Number(availablePp)))return null;
 const payable=modes.filter(m=>m.cost<=Number(availablePp)).sort((a,b)=>b.cost-a.cost);
 return payable.length&&payable.filter(m=>m.cost===payable[0].cost).length===1?payable[0]:null;
}
export function alternatePlayPlan(card,ops=[],availablePp=null){
 const kinds=[...new Set(ops.map(a=>alternateModeKind(a.moveKind)).filter(Boolean))];
 return kinds.map(kind=>({kind,label:alternateModeLabel(kind),mode:resolveAlternateMode(card,kind,availablePp)}));
}
// Display the lower-cost form even when neither form is affordable.
 // Only legalActions can authorize a play. A preview must not create one.
export function alternatePreviewPlan(card,instance={},ops=[],availablePp=null){
 const actual=alternatePlayPlan(card,ops,availablePp);
 if(ops.some(a=>["Play","PlayEnhanced"].includes(a.moveKind)))return null;
 if(actual.length)return actual.length===1&&actual[0].mode?{mode:actual[0].mode,legal:true}:null;
 if(instance.card?.form&&instance.card.form!=="base")return null;
 const pp=resourceNumber(availablePp),cost=visualCardStats(instance,card,"hand").cost;
 if(pp==null||cost==null||pp>=cost)return null;
 const modes=alternateModes(card).filter(m=>m.cost<cost).sort((a,b)=>a.cost-b.cost);
 if(!modes.length)return null;
 // When multiple alternatives exist, show the highest affordable mode
 // only when unique; if none is affordable, show the cheapest unique one.
 const payable=modes.filter(m=>m.cost<=pp);
 const target=payable.length?payable[payable.length-1]:modes[0];
 return modes.filter(m=>m.cost===target.cost).length===1?{mode:target,legal:false}:null;
}
export function alternateFormCard(card=[],mode=null){
 if(!mode)return card;
 const c=[...card];
 c[1]=mode.cost;c[2]=0;c[3]=0;c[4]=mode.text;c[5]=mode.imageHash||card[5];c[6]=null;c[7]="";
 c[9]={...card[9],skillText:mode.text,evoSkillText:"",alternateModes:[]};
 return c;
}
export function abilityText(card=[],evolved=false){
 const raw=(evolved?(card[9]?.evoSkillText||card[7]):null)||card[9]?.skillText||card[4]||"";
 return String(raw).replace(/<\s*(?:br\s*\/?|hr\s*\/?)\s*>/gi,"\n").replace(/<[^>]*>/g,"");
}
// Conservative pre-play condition preview. No speculative execution of
// earlier effects, no evaluation of unrelated evolution/turn-end triggers.
export function abilityConditions(text,player={},ops=[],enemy={},context={}){
 const play=ops.some(a=>a.actionType==="move"&&String(a.moveKind||"").startsWith("Play"));
 const num=v=>v==null||v===""||!Number.isFinite(Number(v))?null:Number(v);
 const rows=[];
 const card=context.card||{},variables=abilityVariables(text,player,context,play);
 const spell=context.zone==="hand"&&context.kind==="spell"&&(!card.card?.form||card.card.form==="base");
 const baseForm=!card.card?.form||card.card.form==="base";
 const compare=(left,right,op)=>left==null||right==null?null:op==="大于"?left>right:op==="小于"?left<right:op==="不为"?left!==right:op==="以下"?left<=right:op==="以上"?left>=right:left===right;
 const add=(kind,current,need,met,token,eligible=true,label=null)=>rows.push({kind,current,need,met,token,eligible,label:label||kind+" "+(current??"—")+"/"+need});
 const src=String(text||"");
 let modeImmediate=false;
 // Each official line is a separate ability paragraph. Only a leading
 // Fanfare marker starts a fanfare; references to Fanfare do not.
 for(const line of src.split(/\r?\n/)){
   const l=line.trim(),fanfare=/^[【〖]入场曲[】〗]/.test(l);
   const deferred=/^(?:在手牌中发动|X起始|[【〖](?:魔力增幅时|进化时|超进化时|谢幕曲|攻击时|交战时|融合|启动|吟唱)|本随从进化时|自己的(?:回合|其他|随从)|对手的回合)/.test(l);
   const mode=/^（\d+）/.test(l);
   if(!mode)modeImmediate=(fanfare||spell&&!deferred)&&/^[【〖](?:入场曲[】〗][【〖])?模式[】〗]/.test(l);
   const immediate=baseForm&&(fanfare||spell&&!deferred&&!mode);
   const chosenMode=baseForm&&mode&&modeImmediate;
   const safePrefix=prefix=>!/若|如果|之后|[【〖](?:进化时|超进化时|谢幕曲|攻击时|交战时|启动)[】〗]/.test(prefix);
   for(const m of l.matchAll(/[【〖](协作|唤灵|连击|爆能强化|土之秘术)[_ ](\d+)[】〗]/g)){
     const kind=m[1],need=Number(m[2]);
     const standaloneEnhance=kind==="爆能强化"&&/^[【〖]爆能强化[_ ]\d+[】〗]/.test(l);
     if(!immediate&&!chosenMode&&!(baseForm&&standaloneEnhance))continue;
     // Combo counts the card about to be played; rally uses current count.
     let current=num(kind==="协作"?player.rally:kind==="唤灵"?player.graveyardCount:kind==="连击"?player.combo:kind==="土之秘术"?soilCount(player,context.catalogue):player.pp);
     if(kind==="连击"&&current!=null&&play)current++;
     // An earlier conditional or another timed trigger in this paragraph
     // can change the meaning of the token; don't assume it is independent.
     const prefix=l.slice(0,m.index);
     const eligible=!chosenMode&&safePrefix(prefix)&&!(kind==="土之秘术"&&/土之印[+＋-]/.test(prefix));
     add(kind,current,need,compare(current,need,"以上"),m[0],eligible);
   }
   if(!immediate)continue;
   let previousX=false;
   for(const m of l.matchAll(/若([^，。；]+)，则/g)){
     const condition=m[1],token=m[0];
     let current=null,need=null,met=null,kind="",label="";
     let n;
     if((n=condition.match(/^(X)?为(\d+)或以上$/))&&(n[1]||previousX)&&Object.hasOwn(variables,"X")){
       kind="X";current=variables.X;need=Number(n[2]);met=compare(current,need,"以上");
     }else if(condition==="本回合中自己【启动】过证据·护符"){
       kind="本回合启动证据";current=typeof player.actedEvidenceThisTurn==="boolean"?Number(player.actedEvidenceThisTurn):null;need=1;met=compare(current,need,"等于");
     }else if((n=condition.match(/^自己的主战者的生命值(大于|小于|等于)对手的主战者的生命值$/))){
       kind="生命值比较";current=num(player.life);need=num(enemy.life);met=compare(current,need,n[1]);label="我方生命 "+(current??"—")+" "+({大于:">",小于:"<",等于:"="}[n[1]])+" 对手生命 "+(need??"—");
     }else if((n=condition.match(/^自己的主战者的生命值为(\d+)(?:或(以上|以下))?$/))){
       kind="生命值";current=num(player.life);need=Number(n[1]);met=compare(current,need,n[2]||"等于");label="生命 "+(current??"—")+" / "+need+(n[2]||"");
     }else if(/^为[【〖]觉醒[】〗]$/.test(condition)){
       kind="觉醒";current=num(player.maxPp);need=7;met=compare(current,need,"以上");
     }else if((n=condition.match(/^自己的能量点最大值为(\d+)$/))){
       kind="PP上限";current=num(player.maxPp);need=Number(n[1]);met=compare(current,need,"等于");
     }else if(/^自己和对手的能量点最大值为10$/.test(condition)){
       kind="双方PP上限";current=num(player.maxPp);need=10;const other=num(enemy.maxPp);met=current==null||other==null?null:current===10&&other===10;label="双方PP上限 "+(current??"—")+" / "+(other??"—")+"（均为10）";
     }else if(/^自己的战场上有(?:超)?进化后的随从$/.test(condition)){
       kind="场上进化随从";need=1;current=Array.isArray(player.board)?player.board.filter(c=>c.type==="follower"&&(condition.includes("超进化")?c.isSuperEvolved:c.isEvolved||c.isSuperEvolved)).length:null;met=compare(current,need,"以上");
     }else if((n=condition.match(/^自己的战场上的护符的张数为(\d+)张或以上$/))||condition==="自己的战场上有护符"){
       kind="场上护符";need=n?Number(n[1]):1;current=Array.isArray(player.board)?player.board.filter(c=>c.type==="amulet").length:null;met=compare(current,need,"以上");
     }else if(condition==="自己的随从在自己的上一回合中攻击过主战者"){
       kind="上回合攻击主战者";need=1;current=typeof player.attackedLeaderPrevTurn==="boolean"?Number(player.attackedLeaderPrevTurn):null;met=compare(current,need,"等于");label=kind+"："+(met==null?"未知":met?"是":"否");
     }else if(condition==="为超进化已解禁的回合"){
       kind="超进化解禁";current=num(player.turnCount);need=typeof player.isSecond==="boolean"?(player.isSecond?6:7):null;met=compare(current,need,"以上");
     }else if((n=condition.match(/^本次对战中进入战场的自己的创造物·随从的种类为(\d+)种或以上$/))){
       kind="创造物种类";current=Array.isArray(player.artifactKinds)?player.artifactKinds.length:null;need=Number(n[1]);met=compare(current,need,"以上");
     }
     if(kind){
       const prefix=l.slice(0,m.index);
       // A previous condition or target-selection-dependent clause can
       // affect subsequent resolution; report it but do not claim certainty.
       const eligible=safePrefix(prefix)||(kind==="X"&&previousX&&/^为\d+或以上$/.test(condition));
       add(kind,current,need,met,token,eligible,label);
       previousX=kind==="X";
     }
   }
 }
 return {rows,variables,active:play&&rows.some(r=>r.eligible&&r.met===true),
  enhance:play?Math.max(0,...rows.filter(r=>r.kind==="爆能强化"&&r.eligible&&r.met===true).map(r=>r.need)):0};
}
export function relatedCards(id,card,catalogue){
 const ids=new Set(),self=String(id);
 const official=card?.[9]?.relatedCardIds;
 if(Array.isArray(official))for(const v of official){
   const k=String(v?.card_id??v?.cardId??v);
   if(k!==self&&catalogue[k])ids.add(k);
 }
 const names=new Map();
 for(const [k,c] of Object.entries(catalogue)){
   const n=c[0];if(n)names.set(n,names.has(n)?null:k);
 }
 for(const m of (abilityText(card)+"\n"+abilityText(card,true)).matchAll(/『([^』]+)』/g)){
   const k=names.get(m[1]);if(k&&k!==self)ids.add(k);
 }
 return [...ids];
}
export function classIcon(value){
 const key=String(value||"").trim().toLowerCase();
 const groups={elf:["elf","forest","forestcraft","精灵","精靈","エルフ"],royal:["royal","sword","swordcraft","皇家护卫","皇家護衛","ロイヤル"],witch:["witch","rune","runecraft","巫师","巫師","ウィッチ"],dragon:["dragon","dragoncraft","龙族","龍族","ドラゴン"],nightmare:["nightmare","nightmarecraft","夜魔","梦魇","夢魘","ナイトメア"],bishop:["bishop","haven","havencraft","主教","ビショップ"],nemesis:["nemesis","portal","portalcraft","复仇者","復仇者","超越者","ネメシス"]};
 return Object.keys(groups).find(k=>groups[k].includes(key))||"";
}

export function catalogueKind(id,card=[]){
 const key=String(id??"");if(!/^[19]\d{7}$/.test(key))return null;
 const kind=({"1":"follower","2":"amulet","3":"spell"})[key[5]]||null;
 if(kind==="follower"&&!(Number(card[3])>0))return null;
 if(kind!=="follower"&&(Number(card[2])!==0||Number(card[3])!==0))return null;
 return kind;
}
// Class-specific persistent resources. Do not show unrelated counters or
// aggregate per-card spellboosts into a misleading player-wide value.
export function leaderResourcePlan(player={},metadata={}){
 const ids=Array.isArray(player.initialDeck)?player.initialDeck.map(c=>c?.card?.cardId??c?.cardId):[];
 const cls=resolveDeckClass({deckCardIds:ids},player,metadata);
 const spec=cls==="elf"?["combo","连击"]:cls==="royal"?["rally","协作"]:null;
 if(!spec)return null;
 const value=resourceNumber(player[spec[0]]);
 return {key:spec[0],label:spec[1],value:value!=null&&Number.isSafeInteger(value)&&value>=0?value:null};
}
export function resourceNumber(v){
 return v==null||v===""||typeof v==="boolean"||!Number.isFinite(Number(v))?null:Number(v);
}
export function faithValues(player={}){
 return Array.isArray(player.crests)?player.crests.filter(c=>resourceNumber(c.faith)!=null).map(c=>({name:String(c.definition??c.name??"信仰"),value:resourceNumber(c.faith)})):[];
}
export function soilCount(player={},catalogue={}){
 if(!Array.isArray(player.board))return null;
 let count=0;
 for(const c of player.board){
   if(c.type!=="amulet")continue;
   const card=catalogue[c.card?.cardId];if(!card)return null;
   if(!/^[【〖]土之印[】〗]/m.test(abilityText(card)))continue;
   const n=resourceNumber(c.stackCount);if(n==null)return null;count+=n;
 }
 return count;
}
export function abilityVariables(text,player={},context={},play=false){
 const num=resourceNumber,card=context.card||{},out={},s=String(text||"");
 const base=s.match(/(?:^|\n)X起始为(\d+)。/);
 const step=s.match(/[【〖]魔力增幅时[】〗]使本卡牌的X\+(\d+)。/);
 if(base&&step){
   const boosts=num(card.boosts);
   out.X=boosts==null?null:Number(base[1])+boosts*Number(step[1]);
 }else if(/X为自己的[【〖]连击[】〗]。/.test(s)){
   const n=num(player.combo);out.X=n==null?null:n+(play?1:0);
 }else if(/X为本次对战中进入战场的自己的创造物·随从的种类。/.test(s)){
   out.X=Array.isArray(player.artifactKinds)?player.artifactKinds.length:null;
 }
 return out;
}

export function dragPlayActions(actions,hand,index){
 if(!Array.isArray(hand)||!Number.isInteger(index)||!hand[index])return [];
 return equivalentHandActions(actions,hand,index).filter(a=>a.actionType==="move"&&typeof a.moveKind==="string"&&a.moveKind.startsWith("Play"));
}
export function dragPlayRoute(ops,practice=false){
 if(!ops.length)return "cancel";
 if(ops.length!==1)return "choose";
 // Null choices is ambiguous in Arena; use the existing confirmation flow.
 return practice||Array.isArray(ops[0].choices)&&ops[0].choices.length===0?"send":"resolve";
}
export function dragStateMatches(start,state){
 return !!start&&!!state&&start.gameId===state.gameId&&String(start.seq)===String(state.seq)&&
 state.isYourTurn===true&&state.status!=="finished"&&!String(state.phase).startsWith("mulligan");
}

// Arena choice numbers are relative, not catalogue ridx values. Map a
// complete, single immediate mode list only when all branches are present.
// Read the official ridx blocks by ability, not by a per-card lookup table.
// Enumerate unordered mode combinations in catalogue order, not click order.
export function modeCombinations(n,k,limit=256){
 if(!Number.isInteger(n)||!Number.isInteger(k)||k<1||k>n||n>16)return null;
 const out=[];
 function visit(start,prefix){
  if(out.length>limit)return;
  if(prefix.length===k){out.push(prefix);return;}
  for(let i=start;i<=n-(k-prefix.length)&&out.length<=limit;i++)visit(i+1,[...prefix,i]);
 }
 visit(0,[]);
 return out.length<=limit?out:null;
}
export function modeCombinationOrdinal(plan,picks){
 if(!plan?.combinations||!Array.isArray(picks)||picks.length!==plan.count||new Set(picks).size!==picks.length||!picks.every(Number.isInteger))return null;
 const sorted=[...picks].sort((a,b)=>a-b);
 const i=plan.combinations.findIndex(c=>c.every((v,j)=>v===sorted[j]));
 return i<0?null:i;
}
export function modeChoicePlan(action,card){
 const choices=action?.choices,kind=action?.moveKind;
 if(!card||!["Play","PlayEnhanced","Act","Evolve","SuperEvolve"].includes(kind)||!Array.isArray(choices)||!choices.length||!choices.every((v,i)=>String(v)===String(i)))return null;
 const evolved=kind==="Evolve"||kind==="SuperEvolve";
 const raw=(evolved?card[9]?.evoSkillText||card[9]?.skillText:card[9]?.skillText)||"";
 if(!raw)return null;
 const plain=s=>s.replace(/<[^>]+>/g,"").trim();
 const sections=raw.split(/<\s*hr\s*\/?\s*>/i).map(s=>s.trim()).filter(Boolean);
 const groups=[];
 const trigger=s=>{const m=s.match(/^(?:费用\d+)?【(入场曲|启动|进化时|超进化时)】/);return m?.[1]||""};
 const modeHead=/【模式】选择([1-9]\d*)个能力发动。/;
 const safePrefix=s=>{
   s=s.replace(/^(?:费用\d+)?【(?:入场曲|启动|进化时|超进化时)】/,"").replace(/^(?:【(?:土之秘术|唤灵|连击|协作)[_ ]\d+】)+/,"");
   return !s||/^(?:(?:召唤\d+个『[^』]+』(?:和\d+个『[^』]+』)*|破坏本卡牌|舍弃自己的所有手牌)。)+$/.test(s);
 };
 for(const section of sections){
   const matches=[...section.matchAll(/<ridx=(\d+)>([\s\S]*?)<\/ridx>/g)];
   if(!matches.length)continue;
   const before=plain(section.slice(0,matches[0].index));
   const h=before.match(modeHead);
   if(!h||[...before.matchAll(/【模式】/g)].length!==1)continue;
   const prefix=before.slice(0,h.index),suffix=before.slice(h.index+h[0].length).trim();
   if(!safePrefix(prefix))continue;
   // Conditional "all modes" and other suffixes are not assumed to be single mode.
   if(suffix&&!/^(?:对本随从造成\d+点伤害。|破坏对手的战场上的随机1个攻击力最大的随从。)$/.test(suffix))continue;
   const modes=matches.map(m=>({index:Number(m[1]),text:plain(m[2]).replace(/^[（(]\d+[）)]\s*/,"")}));
   if(!modes.every((m,i)=>m.index===i&&m.text))continue;
   // Do not hide effects after the mode list in the same ability segment.
   const tail=plain(section.slice(matches.at(-1).index+matches.at(-1)[0].length));
   if(tail)continue;
   groups.push({trigger:trigger(before),modes,count:Number(h[1]),section});
 }
 const wanted=kind==="Act"?"启动":kind==="Evolve"?"进化时":kind==="SuperEvolve"?"超进化时":"入场曲";
 const alias=sections.filter(s=>trigger(plain(s))===wanted&&plain(s).includes("发动与【入场曲】相同的能力。"));
 let relevant=groups.filter(g=>g.trigger===wanted||kind.startsWith("Play")&&!g.trigger);
 if(kind==="SuperEvolve"){
   const ordinary=sections.filter(s=>trigger(plain(s))==="进化时");
   const sup=sections.filter(s=>trigger(plain(s))==="超进化时");
   if(ordinary.length&&sup.length)return null;
   if(!sup.length)relevant=groups.filter(g=>g.trigger==="进化时");
 }
 if(!relevant.length&&(alias.length===1||kind==="SuperEvolve"&&!sections.some(s=>trigger(plain(s))==="超进化时")&&sections.some(s=>trigger(plain(s))==="进化时"&&plain(s).includes("发动与【入场曲】相同的能力。"))))relevant=groups.filter(g=>g.trigger==="入场曲");
 if(relevant.length!==1)return null;
 const g=relevant[0];
 if(kind==="PlayEnhanced"&&/【爆能强化/.test(plain(raw)))return null;
 if(g.count>g.modes.length)return null;
 const options=g.modes.map(m=>({ordinal:m.index,text:m.text}));
 const automatic=g.modes.every(m=>!/选择|【模式】|进化|融合|启动|亡者召还|若|如果|否则|(?:指定|选取|挑选)/.test(m.text));
 // Arena exposes C(n,k) ordinals for independent multi-mode effects.
 // The real 11043310 four-choose-two action confirms ordinal 1 = modes 1+3.
 // A complete contiguous set plus a single unconditional immediate mode list
 // is required; ambiguous or target-dependent branches stay in the raw UI.
 if(g.count>1&&g.count<g.modes.length&&automatic){
   const combinations=modeCombinations(g.modes.length,g.count,choices.length);
   if(combinations?.length===choices.length)return {options,simple:true,count:g.count,combinations};
 }
 if(g.modes.length!==choices.length)return null;
 // Preserve the existing sequential choice UI for other ability shapes.
 const simple=g.count===1&&g.modes.every(m=>!/选择|【模式】|进化|融合|启动|亡者召还/.test(m.text));
 return {options,simple};
}

export function pollSnapshotStatus(previous,next){
 if(!previous||!next||previous.gameId!==next.gameId)return "changed";
 const a=previous.seq,b=next.seq;
 if(a!=null&&b!=null&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Number(b)<Number(a))return "stale";
 return JSON.stringify(previous)===JSON.stringify(next)?"unchanged":"changed";
}

 // Attack targets come exclusively from the current authoritative legal actions.
export function dragAttackTargets(actions,board,enemy,index){
 if(!Array.isArray(board)||!Number.isInteger(index)||board[index]?.type!=="follower")return [];
 const ops=cardActions(actions,"board",index),targets=[];
 for(const a of ops){
   if(a.moveKind==="AttackLeader"){targets.push({zone:"leader",index:null,action:a});continue;}
   if(a.moveKind!=="Attack"||a.target==null||a.target===""||typeof a.target==="boolean")continue;
   const i=Number(a.target);
   if(!Number.isInteger(i)||i<0||enemy?.[i]?.type!=="follower")continue;
   targets.push({zone:"enemy",index:i,action:a});
 }
 // An ambiguous destination must not silently select one of several actions.
 return targets.filter(t=>targets.filter(x=>x.zone===t.zone&&x.index===t.index).length===1);
}
export function dragAttackAction(actions,board,enemy,index,zone,target){
 return dragAttackTargets(actions,board,enemy,index).find(t=>t.zone===zone&&t.index===target)?.action??null;
}

export const battleSettings=[
 ["end-confirm","回合结束确认"],["end-attack","还有可以攻击的随从时"],["end-play","还有可以使用的卡牌时"],
 ["end-extra","还有可以通过额外能量点使用的卡牌时"],["end-fuse","还有可以融合的卡牌时"],
 ["end-act","还有可以启动的护符时"],["evolve-confirm","进化前确认（含超进化）"],
 ["fuse-confirm","使用仍可融合的卡牌前提醒"],["act-confirm","启动前确认"],
 ["turn-notice","回合切换提醒"],["unlock-notice","进化及超进化解禁提醒"]
];
export function evolveDragTargets(actions,board,kind){
 if(!["Evolve","SuperEvolve"].includes(kind)||!Array.isArray(board))return [];
 const valid=(actions||[]).filter(a=>a.actionType==="move"&&a.moveKind===kind&&a.index!=null&&board[Number(a.index)]?.type==="follower");
 return valid.filter(a=>valid.filter(b=>Number(b.index)===Number(a.index)).length===1).map(a=>({index:Number(a.index),zone:"board",action:a}));
}
export function endTurnWarnings(actions,me,catalogue,enabled=()=>true){
 const ops=(actions||[]).filter(a=>a.actionType==="move"),out=[];
 const count=(kind,arr,label)=>{const n=new Set(arr.filter(a=>a.index!=null).map(a=>Number(a.index))).size;if(n&&enabled(kind))out.push({key:kind,count:n,label});};
 count("end-attack",ops.filter(a=>["Attack","AttackLeader"].includes(a.moveKind)),"仍有随从可以攻击");
 const play=ops.filter(a=>String(a.moveKind).startsWith("Play")),normal=[],extra=[];
 for(const a of play){
   const c=me.hand?.[Number(a.index)],card=catalogue[c?.card?.cardId];
   let cost=visualCardStats(c||{},card||[],"hand").cost;
   if(a.moveKind==="PlayEnhanced"){
     const thresholds=[...abilityText(card).matchAll(/【爆能强化[_ ](\d+)】/g)].map(m=>+m[1]);
     const pp=Number(me.pp);
     const reachable=thresholds.filter(n=>n<=pp+(extraPpStatus(me,true).available?1:0));
     cost=reachable.length?Math.max(...reachable):null;
   }else if(a.moveKind!=="Play")cost=null;
   if(cost!=null&&cost>Number(me.pp)&&extraPpStatus(me,true).available)extra.push(a);else normal.push(a);
 }
 count("end-play",normal,"仍有卡牌可以使用");
 count("end-extra",extra,"仍有卡牌可以通过额外能量点使用");
 count("end-fuse",ops.filter(a=>a.moveKind==="Fuse"),"仍有卡牌可以融合");
 count("end-act",ops.filter(a=>a.moveKind==="Act"),"仍有卡牌可以启动");
 return out;
}
export function turnNoticePlan(state,previousKey){
 if(!state?.battle||state.status==="finished"||String(state.phase).startsWith("mulligan"))return null;
 const seat=Number(state.yourSeat);
 if(![0,1].includes(seat))return null;
 const own=!!state.isYourTurn,active=own?seat:1-seat,p=active===0?state.battle.first:state.battle.second;
 const turn=resourceNumber(p?.turnCount);
 if(turn==null)return null;
 const key=[state.gameId??"local",active,turn,state.battle.totalTurns??""].join(":");
 if(key===previousKey)return null;
 const ep=active===1?4:5,sep=active===1?6:7;
 let subtitle=turn<ep?"离进化解禁还有 "+(ep-turn)+" 回合":turn===ep?"进化解禁":turn<sep?"离超进化解禁还有 "+(sep-turn)+" 回合":turn===sep?"超进化解禁":"第 "+turn+" 回合";
 return {key,own,turn,subtitle};
}

// A registered deck's eight-digit catalogue IDs encode class in digit four.
// Neutral cards do not identify a class; mixed/unknown decks stay unresolved.
export function resolveDeckClass(...sources){
 for(const s of sources){
   const direct=classIcon(s?.deckClass);if(direct)return direct;
 }
 const icons=["","elf","royal","witch","dragon","nightmare","bishop","nemesis"];
 for(const s of sources){
   const ids=Array.isArray(s?.deckCardIds)&&s.deckCardIds.length?s.deckCardIds:Array.isArray(s?.deckCards)?s.deckCards.map(c=>c?.cardId):[];
   if(!ids.length||ids.some(id=>!/^1\d{2}[0-7]\d{4}$/.test(String(id))))continue;
   const classes=new Set(ids.map(id=>icons[Number(String(id)[3])]).filter(Boolean));
   if(classes.size===1)return [...classes][0];
 }
 return "";
}

 
// Only accept paths supported by both relays. A poll response can omit its
// unchanged path; never invent a new token. Explicit pathless waiting can
// enter the bounded join-game recovery below.
export function matchResponse(data, previousPath = "") {
  const validPath = value => {
    if (typeof value !== "string") return "";
    const path = value.replace(/^\/?(api\/)?/, "");
    return /^matchmaking\/[\w-]+$/.test(path) ? path : "";
  };
  const previous = validPath(previousPath);
  if (data != null && (typeof data !== "object" || Array.isArray(data)))
    return {kind:"invalid",reason:"response-shape"};
  if (data?.gameId != null && data.gameId !== "") {
    if (typeof data.gameId !== "string" || !/^[\da-f-]+$/.test(data.gameId))
      return {kind:"invalid",reason:"game-id"};
    return {kind:"matched",gameId:data.gameId};
  }
  // Defensive handling of explicit terminal states; unknown states do not
  // create a fresh matchmaking request or discard the existing path.
  if (typeof data?.status === "string" &&
      ["expired","cancelled","canceled","failed"].includes(data.status.toLowerCase()))
    return {kind:"ended"};
  if (data?.pollPath != null && data.pollPath !== "") {
    const path = validPath(data.pollPath);
    return path ? {kind:"waiting",path} : {kind:"invalid",reason:"poll-path"};
  }
  if (previous) return {kind:"waiting",path:previous};
  // Arena can allocate a game while returning waiting without a queue token.
  if (typeof data?.status === "string" && data.status.toLowerCase() === "waiting")
    return {kind:"recover"};
  return {kind:"invalid",reason:"missing-path"};
}
export function isTerminalMatchHttp(status) {
  return [401,403,404,410].includes(status);
}

// Re-enter only after explicit pathless waiting. The server may already have
// created the game; join-game has been observed to recover that existing game.
// Never overlap requests or retry indefinitely; cancellation invalidates late replies.
export async function recoverMatch({request,active,wait,onAttempt=()=>{}}) {
  let reason="missing-path";
  for (let attempt=1;attempt<=3;attempt++) {
    if (!active()) return {kind:"stopped"};
    onAttempt(attempt);
    await wait(2000);
    if (!active()) return {kind:"stopped"};
    try {
      const data=await request();
      if (!active()) return {kind:"stopped"};
      const result=matchResponse(data);
      if (["matched","waiting","ended"].includes(result.kind))
        return {kind:"resolved",data};
      reason=result.reason||"missing-path";
    } catch (e) {
      if (!active()) return {kind:"stopped"};
      if (isTerminalMatchHttp(e?.httpStatus))
        return {kind:"failed",reason:"terminal-http",httpStatus:e.httpStatus};
      reason="request-error";
    }
  }
  return {kind:"failed",reason};
}

// Official CHS card art is a 530x687 complete card, with printed stats.
// The sampled evolved card retains its original printed attack/defense.
// Compare the actual stat against the printed value, not the evolved total.
export function officialStatPlan(card={},catalogue=[],zone="board"){
 const v=visualCardStats(card,catalogue,zone), hand=zone==="hand";
 const hasArt=Boolean((card.isEvolved||card.isSuperEvolved)&&catalogue[6]||catalogue[5]);
 const printedFollower=v.baseAtk!=null&&v.baseHp>0;
 const result=[];
 const add=(kind,value,base,tone,canOverlay)=>{
   if(value==null||!Number.isFinite(value))return;
   const overlay=hasArt&&canOverlay&&base!=null;
   if(overlay&&value===base)return;
   result.push({kind,value,tone,overlay});
 };
 if(hand&&v.cost!=null&&v.baseCost!=null&&v.cost!==v.baseCost)
   add("cost",v.cost,v.baseCost,v.costTone,true);
 if(!hand&&card.type==="follower"||hand&&printedFollower){
   add("attack",v.attack,v.baseAtk,v.atkTone,printedFollower);
   add("health",v.hp,v.baseHp,v.hpTone,printedFollower);
 }
 return result;
}

// Reconstruct only the colored interior. Coordinates and vertical color stops
// measured from official 530x687 CHS PNG samples; original outlines stay visible.
const officialStatGeometry={
 cost:{path:"M63 47 Q90 47 103 71 Q114 90 107 113 Q97 139 63 141 Q32 139 20 115 Q12 93 22 70 Q35 47 63 47Z",x:63,y:124,top:45,bottom:145,colors:[[0,"#217432"],[.2,"#2d6e29"],[.4,"#579f46"],[.45,"#5ba548"],[.50,"#4a9f32"],[.65,"#53b22d"],[.85,"#4ea51d"],[1,"#50ca10"]],font:95,single:50,wide:66,wideY:118},
 attack:{path:"M68 568 L100 605 L103 610 L89 645 L88 649 L107 652 L103 658 L82 661 L81 667 L54 667 L53 661 L31 658 L28 652 L47 649 L46 645 L31 610 L36 605 Z",x:68,y:650,top:565,bottom:670,colors:[[0,"#0545b6"],[.25,"#0646b5"],[.43,"#1051b8"],[.52,"#175aba"],[.67,"#2268bc"],[.8,"#266bb7"],[1,"#2973be"]],font:94,single:49,wide:49,wideY:644},
 health:{path:"M465 574 Q482 576 499 584 L502 610 Q502 632 496 645 Q487 661 465 668 Q444 661 433 645 Q425 632 427 610 L429 584 Q447 576 465 574 Z",x:465,y:648,top:570,bottom:670,colors:[[0,"#823535"],[.25,"#913737"],[.4,"#aa3b3b"],[.5,"#b23c3c"],[.65,"#ba3e3d"],[.8,"#c43f3f"],[1,"#c63f3f"]],font:94,single:49,wide:65,wideY:642}
};
export function officialStatMarkup(entries=[],scope="card"){
 const groups=entries.filter(s=>s.overlay&&Object.hasOwn(officialStatGeometry,s.kind)&&Number.isFinite(s.value));
 if(!groups.length)return "";
 const prefix="official-stat-"+String(scope).replace(/[^a-zA-Z0-9_-]/g,"_");
 const defs=groups.map(s=>{
   const g=officialStatGeometry[s.kind],id=prefix+"-"+s.kind;
   return '<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="0" y1="'+g.top+'" x2="0" y2="'+g.bottom+'">'+g.colors.map(([offset,color])=>'<stop offset="'+offset+'" stop-color="'+color+'"/>').join("")+'</linearGradient>';
 }).join("");
 const parts=groups.map(s=>{
   const g=officialStatGeometry[s.kind],label=String(s.value),wide=label.length>1;
   const fill=s.tone==="stat-up"?"#baff78":s.tone==="stat-down"||s.tone==="stat-damaged"?"#ff9c91":"#fffcec";
   const stroke=s.kind==="cost"?"#225127":s.kind==="attack"?"#102e66":"#61262a";
   return '<g class="official-stat-'+s.kind+'" data-value="'+label+'"><path d="'+g.path+'" fill="url(#'+prefix+'-'+s.kind+')"/><text x="'+g.x+'" y="'+(wide?g.wideY:g.y)+'" font-size="'+(wide?65:g.font)+'" textLength="'+(wide?g.wide:g.single)+'" lengthAdjust="spacingAndGlyphs" text-anchor="middle" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill">'+label+'</text></g>';
 }).join("");
 return '<svg class="official-stat-overlay" viewBox="0 0 530 687" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><defs>'+defs+'</defs>'+parts+'</svg>';
}


// Battle-only semantic effects, sourced from runtime keywords, not printed
// ability descriptions. Readiness remains an independent outer outline.
const battlefieldMaskKinds = [
  {label:"守护",kind:"ward",color:"#7edc51"},
  {label:"毁灭",kind:"bane",color:"#a26be2"},
  {label:"虹吸",kind:"drain",color:"#e24c5f"},
  {label:"屏障",kind:"barrier",color:"#60cfff"},
  {label:"灵气",kind:"aura",color:"#a6ed7b"},
  {label:"威慑",kind:"intimidate",color:"#50d9e1"},
  {label:"潜行",kind:"stealth",color:"#1b202a"},
  {label:"免疫能力破坏",kind:"destroy-proof",color:"#f3d281"},
  {label:"无法攻击",kind:"attack-sealed",color:"#a5abb7"}
];
// All geometry is static, with no injected IDs, URLs or catalogue markup.
// Each SVG uses its own viewport so multiple copies can coexist safely.
const battlefieldSymbols={
 ward:'<path d="M50 9 83 23v27c0 20-15 33-33 42-18-9-33-22-33-42V23Z" fill="#244e38" stroke="#b6f49a" stroke-width="5"/><path d="M50 19v60M26 39h48" stroke="#83d778" stroke-width="3" opacity=".85"/><path d="M25 27 50 17l25 10" fill="none" stroke="#efffd2" stroke-width="2"/>',
 bane:'<path d="M28 88 72 19" stroke="#231330" stroke-width="12" stroke-linecap="round"/><path d="M28 88 72 19" stroke="#d7b1ff" stroke-width="6" stroke-linecap="round"/><path d="M72 19C56 7 24 6 8 31c21-12 39-8 48 10l12-11C84 22 92 14 93 7 84 11 78 15 72 19Z" fill="#b989f3" stroke="#f5dcff" stroke-width="3" stroke-linejoin="round"/>',
 drain:'<path d="M50 8C38 28 17 48 17 65a33 33 0 0 0 66 0C83 48 62 28 50 8Z" fill="#b6324f" stroke="#ffb0ba" stroke-width="4"/><path d="M36 45c-10 12-12 20-6 29" fill="none" stroke="#ffe4e8" stroke-width="5" stroke-linecap="round"/><path d="M47 84c16 0 27-10 28-23" fill="none" stroke="#6b1633" stroke-width="3"/>'
};
// Diagonal chains use alternating rotated oval links and a central lock.
// Static SVG geometry; no IDs, external URLs or animation of card art.
function sealedChain(angle){
 const links=Array.from({length:11},(_,i)=>{
  const x=5+i*9;
  return '<ellipse cx="'+x+'" cy="50" rx="7" ry="3.8" fill="none" stroke="#252831" stroke-width="4.7"/><ellipse cx="'+x+'" cy="50" rx="7" ry="3.8" fill="none" stroke="'+(i%2?"#c0c7d1":"#838d9e")+'" stroke-width="2.3"/><path d="M'+(x-3)+' 47.2h6" stroke="#edf0f5" stroke-width=".8" opacity=".8"/>';
 }).join("");
 return '<g transform="rotate('+angle+' 50 50)">'+links+'</g>';
}
const battlefieldShapes={
 "destroy-proof":'<g fill="none"><ellipse cx="50" cy="49" rx="46" ry="47" fill="#ffc84a" fill-opacity=".07" stroke="#b97c24" stroke-width="5"/><ellipse cx="50" cy="49" rx="44" ry="44" stroke="#ffe79a" stroke-width="2.8"/><ellipse cx="50" cy="49" rx="40" ry="40" stroke="#f6d27a" stroke-width="1.1" stroke-dasharray="10 3"/><path d="M9 38C20 3 76-4 91 31M10 68c14 30 61 36 80 0" stroke="#fff7c9" stroke-width="2"/><path d="m50 3 7 7-7 7-7-7Zm0 78 7 7-7 7-7-7Z" fill="#ffde8a" stroke="#fff4c5" stroke-width="1"/></g>',
 "attack-sealed":'<g>'+sealedChain(40)+sealedChain(-40)+'<path d="M42 47v-5a8 8 0 0 1 16 0v5" stroke="#252831" stroke-width="6" fill="none"/><path d="M42 47v-5a8 8 0 0 1 16 0v5" stroke="#d3d6dc" stroke-width="3" fill="none"/><rect x="37" y="46" width="26" height="20" rx="3" fill="#363b47" stroke="#c7cbd3" stroke-width="2"/><circle cx="50" cy="54" r="2.4" fill="#14171f"/><path d="M50 55v5" stroke="#14171f" stroke-width="2.5"/></g>',
 aura:'<g fill="#8fe76b" fill-opacity=".10" stroke="#baf898" stroke-width="1.7" stroke-linejoin="round"><path d="M50 2 96 48 50 94 4 48Z"/><path d="M50 12 85 48 50 84 15 48Z"/><path d="M50 2 50 94M4 48h92" fill="none" opacity=".55"/><path d="m50 2 9 9-9 9-9-9Zm0 74 9 9-9 9-9-9ZM4 48l9-9 9 9-9 9Zm74 0 9-9 9 9-9 9Z" fill-opacity=".35"/></g>',
 intimidate:'<g fill="none" stroke="#48e2de" stroke-linejoin="round"><ellipse cx="50" cy="50" rx="44" ry="45" stroke-width="2.4" stroke-dasharray="15 4 3 4"/><ellipse cx="50" cy="50" rx="39" ry="40" stroke-width=".9" opacity=".8"/><path d="M50 3 55 11 50 8 45 11ZM3 50l8-5-3 5 3 5Zm94 0-8-5 3 5-3 5ZM50 97l-5-8 5 3 5-3Z" fill="#b9fff0" stroke-width=".8"/></g>',
 barrier:'<g fill="none"><ellipse cx="50" cy="49" rx="47" ry="47" fill="#35bdf9" fill-opacity=".08" stroke="#43bdff" stroke-opacity=".55" stroke-width="5"/><ellipse cx="50" cy="49" rx="44" ry="44" stroke="#a8efff" stroke-width="2"/><path d="M10 40C20 4 76-6 90 31M11 69c15 29 57 35 77 3" stroke="#e2fbff" stroke-width="1.6" stroke-linecap="round"/><path d="m50 4 6 5-6 6-6-6Z" fill="#c1f4ff" stroke="#59c9ff" stroke-width="1"/></g>'
};

export function battlefieldStatusPlan(c={},catalogue=[],zone="board"){
  const empty={masks:[],lastWord:false,hiddenLabels:[]};
  if(!["board","enemy"].includes(zone)||!["follower","amulet"].includes(c.type))return empty;
  if(!((c.isEvolved||c.isSuperEvolved)&&catalogue[6]||catalogue[5]))return empty;
  const effects=cardEffects(c,zone);
  // Aura is also an effective keyword on public amulets (e.g. Evidence).
  const masks=battlefieldMaskKinds.filter(m=>(c.type==="follower"||["aura","destroy-proof"].includes(m.kind))&&effects.some(e=>e.label===m.label));
  const on=v=>v===true||v===1||v==="1"||v==="true";
  const normalForm=!c.card?.form||c.card.form==="base";
  // Only a standalone keyword heading describes the card's own Last Words.
  // A Fanfare that grants or mentions Last Words is not a Last Words ability.
  const printed=normalForm&&/^[\t ]*[【〖]谢幕曲[】〗]/m.test(abilityText(catalogue,Boolean(c.isEvolved||c.isSuperEvolved)));
  const granted=on(c.grantLastWordSummonSelf)||on(c.grantLastWordDmgOpp2);
  const lastWord=!on(c.abilitiesLost)&&!on(c.lastWordLost)&&(printed||granted);
  // Tint supplements the text; it does not replace keyword badges.
  const hiddenLabels=[];
  if(lastWord)hiddenLabels.push(...effects.filter(e=>e.label.startsWith("谢幕曲：")).map(e=>e.label));
  return {masks,lastWord,hiddenLabels};
}
export function battlefieldStatusMarkup(plan={}){
  const masks=Array.isArray(plan.masks)?plan.masks:[];
  const known=battlefieldMaskKinds.filter(m=>masks.some(s=>s.kind===m.kind));
  // One low-opacity main tint, distinct geometries for concurrent effects.
  const has=kind=>known.some(m=>m.kind===kind);
  const main=["bane","drain","ward"].find(has);
  const tint=main?'<span class="battlefield-tint battlefield-tint-'+main+'"></span>':"";
  const fog=has("stealth")?'<span class="battlefield-stealth"></span>':"";
  const shapes=["aura","intimidate","barrier","destroy-proof","attack-sealed"].filter(has).filter(kind=>kind!=="barrier"||!has("destroy-proof")).map(kind=>'<svg class="battlefield-shape battlefield-shape-'+kind+'" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">'+battlefieldShapes[kind]+'</svg>').join("");
  const symbols=["ward","bane","drain"].filter(has);
  const icons=symbols.length?'<span class="battlefield-symbols" data-count="'+symbols.length+'">'+symbols.map(kind=>'<svg class="battlefield-symbol battlefield-symbol-'+kind+'" viewBox="0 0 100 100" focusable="false">'+battlefieldSymbols[kind]+'</svg>').join("")+'</span>':"";
  const art=known.length?'<span class="battlefield-status-art" aria-hidden="true">'+tint+fog+shapes+icons+'</span>':"";
  const skull=plan.lastWord===true?'<svg class="battlefield-last-word" viewBox="0 0 80 80" role="img" aria-label="谢幕曲" xmlns="http://www.w3.org/2000/svg"><title>谢幕曲</title><circle cx="40" cy="40" r="37" fill="#19232f" stroke="#d7b774" stroke-width="3"/><circle cx="40" cy="40" r="32" fill="none" stroke="#806a43" stroke-width="1"/><path fill="#f2e6cb" d="M40 17c-14 0-23 10-23 22 0 9 5 15 12 18v7h22v-7c7-3 12-9 12-18 0-12-9-22-23-22Z"/><g fill="#19232f"><ellipse cx="31" cy="39" rx="7" ry="8"/><ellipse cx="49" cy="39" rx="7" ry="8"/><path d="m40 47-4 7h8Z"/><path d="M33 57h3v7h-3zm10 0h3v7h-3z"/></g></svg>':"";
  return art+skull;
}


// Public log history is kept independent of the temporary animation queue.
export function opponentTurnHistory(logs,seat,seq){
 const empty={rows:[],complete:false};
 if(!Array.isArray(logs)||seat==null||![0,1].includes(Number(seat))||seq==null||!Number.isFinite(Number(seq)))return empty;
 const enemy=1-Number(seat);
 const sorted=logs.filter(l=>l&&l.seq!=null&&Number.isFinite(Number(l.seq))&&Number(l.seq)<=Number(seq))
  .map((l,i)=>({l,i})).sort((a,b)=>Number(a.l.seq)-Number(b.l.seq)||a.i-b.i).map(x=>x.l);
 const side=l=>l.seat==null?null:Number(l.seat);
 const desc=l=>String(l.description??"").trim();
 const end=l=>/^(?:先攻|後攻|先手|后手|後手)?(?:が|の|[：: ]+)?(?:ターン終了|结束回合|回合结束|End Turn)[。！!\s]*$/i.test(desc(l))||/^(?:end_turn|endturn)$/i.test(String(l.actionType??""));
 const start=l=>/^(?:先攻|後攻|先手|后手|後手)?(?:が|の|[：: ]+)?(?:ターン開始|回合开始|开始回合|Start Turn)[。！!\s]*$/i.test(desc(l))||/^(?:start_turn|startturn)$/i.test(String(l.actionType??""));
 let last=-1;
 for(let i=0;i<sorted.length;i++)if(side(sorted[i])===enemy&&end(sorted[i]))last=i;
 if(last>=0){
   let first=0;
   for(let i=last-1;i>=0;i--){
     const l=sorted[i];
     if(side(l)===enemy&&start(l)){first=i;break;}
     if(end(l)&&(side(l)===enemy||side(l)===Number(seat))){first=i+1;break;}
   }
   return {rows:sorted.slice(first,last+1).filter(l=>side(l)===enemy),complete:true};
 }
 let first=0;
 for(let i=sorted.length-1;i>=0;i--)if(side(sorted[i])===Number(seat)&&end(sorted[i])){first=i+1;break;}
 return {rows:sorted.slice(first).filter(l=>side(l)===enemy),complete:false};
}
