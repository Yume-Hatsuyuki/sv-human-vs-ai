import {test} from "node:test";
import assert from "node:assert/strict";
import {opponentTurnHistory} from "./public/core.js";
const row=(seq,seat,description)=>({seq,seat,description});
const logs=[row(1,1,"後攻がターン終了"),row(2,0,"先攻のターン開始"),row(3,0,"カードをプレイ"),row(3,null,"system"),row(4,0,"ダメージ"),row(5,0,"先攻がターン終了"),row(6,1,"own action"),row(7,1,"後攻がターン終了"),row(8,0,"next action"),row(9,0,"先攻がターン終了")];
test("previous opponent turn is complete and persists through own and next enemy actions",()=>{
 for(const seq of [5,6,7,8])assert.deepEqual(opponentTurnHistory(logs,1,seq),{rows:[logs[1],logs[2],logs[4],logs[5]],complete:true});
 assert.deepEqual(opponentTurnHistory(logs,1,9),{rows:[logs[8],logs[9]],complete:true});
});
test("replay cutoff excludes future events and handles missing boundaries",()=>{
 assert.deepEqual(opponentTurnHistory(logs,1,4),{rows:[logs[1],logs[2],logs[4]],complete:false});
 assert.deepEqual(opponentTurnHistory(null,1,4),{rows:[],complete:false});
});
test("opponent history preserves all same-sequence log lines, not just animation cues",()=>{
 const a=[row(1,1,"结束回合"),row(2,0,"使用卡牌"),row(2,0,"召唤"),row(2,0,"召唤"),row(3,0,"结束回合")];
 assert.deepEqual(opponentTurnHistory(a,1,3).rows,a.slice(1));
});
