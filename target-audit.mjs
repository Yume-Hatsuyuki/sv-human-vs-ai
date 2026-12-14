import fs from "node:fs";
import {abilityText,directChoicePlan} from "./public/core.js";
const cards=JSON.parse(fs.readFileSync(process.argv[2]||"public/cards.json","utf8"));
const report={total:Object.keys(cards).length,entries:[],note:"Static inventory. Supported pattern is not proof of actual runtime candidate order."};
for(const [id,c] of Object.entries(cards)){
 const lines=[...new Set((abilityText(c)+"\n"+abilityText(c,true)).split(/\r?\n/))].filter(l=>/选择|【融合】/.test(l));
 if(!lines.length)continue;
 const me={board:[{type:"follower"},{type:"follower"},{type:"amulet"}],hand:[{card:{cardId:1}},{card:{cardId:2}}]},enemy={board:[{type:"follower"},{type:"follower"},{type:"amulet"}]};
 const preview=[];
 for(const moveKind of ["Play","PlayEnhanced","Evolve","SuperEvolve","Act"])for(const n of [1,2,3]){
 const p=directChoicePlan({actionType:"move",moveKind,index:0,choices:Array.from({length:n},(_,i)=>i)},c,me,enemy);
 if(p)preview.push({moveKind,zone:p.zone,count:n});
 }
 report.entries.push({id,name:c[0],lines,preview,review:lines.some(l=>/选择[2-9]|模式|融合|若|选择.*选择|主战者/.test(l))||!preview.length});
}
fs.writeFileSync(process.argv[3]||"target-audit.json",JSON.stringify(report,null,2));
console.log({total:report.total,targetCards:report.entries.length,previewCards:report.entries.filter(x=>x.preview.length).length,reviewCards:report.entries.filter(x=>x.review).length});
