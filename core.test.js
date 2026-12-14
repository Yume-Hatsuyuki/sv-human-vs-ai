import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeDeck, payload } from "./public/core.js";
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
