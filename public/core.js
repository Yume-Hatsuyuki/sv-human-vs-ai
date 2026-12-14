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

 
// The server consumes extra PP automatically: this is a visual indicator, not an action.
export function extraPpStatus(player, ownTurn) {
  const turn=Number(player.turnCount)||0, early=turn<=5;
  if (!player.isSecond) return {available:false,label:"先手"};
  if (player.extraPpUsedThisTurn || player.extraPpSpentThisTurn)
    return {available:false,label:"本回合已使用"};
  const used=early?player.extraPpEarlyUsed:player.extraPpLateUsed;
  if (used) return {available:false,label:early?"后期可再次使用":"已使用"};
  return {available:!!ownTurn,label:ownTurn?"可用 · 自动消耗":"等待己方回合"};
}
