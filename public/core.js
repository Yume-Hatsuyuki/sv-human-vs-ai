const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
export function decodeDeck(text) {
  let hash = text.trim();
  if (/^https?:/.test(hash))
    hash = new URL(hash).searchParams.get("hash") || "";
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
  if (zone !== "board" || card.type !== "follower") return "";
  if (ops.some(a => a.moveKind === "AttackLeader")) return "ready-blue";
  if (ops.some(a => a.moveKind === "Attack")) return "ready-yellow";
  // A newly played/evolved rush follower with no possible target still displays rush.
  const keywords = Number(card.keywords || 0);
  const max = keywords & 4096 ? 3 : keywords & 2048 || card.tempAttack2 ? 2 : 1;
  const rush = card.rushReady || (card.playedThisTurn && ((keywords & 4) || card.isEvolved || card.isSuperEvolved));
  if (!enemyBoard.some(c => c.type === "follower") && rush &&
      !card.cantAttack && !(keywords & 8192) && !card.used &&
      Number(card.attacksThisTurn || 0) < max && Number(card.attack) > 0)
    return "ready-yellow";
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
      publicSpent:null,playedOrigCostMask:null,crests:p.crests||[]};
  }
  const done=index===frames.length-1;
  return {gameId:replay.gameId,seq:frame.seq,phase:frame.phase,status:done?"finished":"playing",yourSeat:seat,
    isYourTurn:false,legalActions:[],battle:{first:player(frame.first,frame.firstHand,false),
      second:player(frame.second,frame.secondHand,true),winner:done?replay.winnerSeat:null,isDraw:false,isBothLose:false}};
}
