import fs from "node:fs";
import { abilityText, abilityConditions, catalogueKind } from "./public/core.js";
const cards=JSON.parse(fs.readFileSync(process.argv[2]||"public/cards.json","utf8"));
const groups=["中立","精灵","皇家护卫","巫师","龙族","梦魇","主教","超越者"];
const terms=/[【〖]([^】〗]+)[】〗]/g;
const interesting=/连击|协作|魔力增幅|土之秘术|土之印|觉醒|唤灵|亡者召还|信仰|吟唱|启动|创造物|融合|模式|爆能强化|奥义|证据|若|X为|X起始|激奏|结晶|瞬念召唤/;
const report={cardCount:Object.keys(cards).length,classes:{},cards:[],notes:["Coverage inventory, not a simulation or proof of rules correctness.","Class and card type inferred from catalogue ID layout; unknowns kept separate.","Mode branches, variable targets, hidden information and later triggers are not guaranteed."]};
for(const [id,card] of Object.entries(cards)){
 const group=groups[Number(id[3])]||"未知",kind=catalogueKind(id,card);
 const text=abilityText(card),all=text+"\n"+abilityText(card,true);
 const tokens=[...new Set([...all.matchAll(terms)].map(m=>m[1]))];
 const player={combo:20,rally:30,pp:10,maxPp:10,graveyardCount:30,life:20,turnCount:10,isSecond:false,board:[],artifactKinds:[1,2,3],crests:[{faith:20}],actedEvidenceThisTurn:true,attackedLeaderPrevTurn:true};
 const plan=abilityConditions(text,player,[{actionType:"move",moveKind:"Play"}],{life:1,maxPp:10},{card:{boosts:20},kind,zone:"hand",catalogue:cards});
 const entry=report.classes[group]??={count:0,kindUnknown:0,mechanicCards:0,previewRows:0,reviewCards:0,keywords:{}};
 entry.count++;if(!kind)entry.kindUnknown++;
 if(!interesting.test(all))continue;
 entry.mechanicCards++;entry.previewRows+=plan.rows.length;
 for(const token of tokens)entry.keywords[token]=(entry.keywords[token]||0)+1;
 const review=all.split(/\n/).filter(l=>interesting.test(l)&&!plan.rows.some(r=>r.eligible&&r.token&&l.includes(r.token)));
 if(review.length)entry.reviewCards++;
 report.cards.push({id,name:card[0],class:group,kind,tokens,preview:plan.rows.map(r=>({kind:r.kind,threshold:r.need,eligible:r.eligible})),review});
}
fs.writeFileSync(process.argv[3]||"ability-audit-matrix.json",JSON.stringify(report,null,2));
console.log(JSON.stringify({cardCount:report.cardCount,classes:Object.fromEntries(Object.entries(report.classes).map(([k,{keywords,...v}])=>[k,v]))},null,2));
