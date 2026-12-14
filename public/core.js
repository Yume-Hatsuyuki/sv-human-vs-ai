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
