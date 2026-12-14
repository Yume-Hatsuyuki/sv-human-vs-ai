const root="https://api.sv-ai-arena.dev/api";
const get=async path=>{const r=await fetch(root+path,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json();};
const rows=await get("/games?status=finished");
if(!Array.isArray(rows))throw Error("Unexpected list");
const candidates=rows.filter(x=>x.status==="finished"&&Number(x.actionCount)>0);
const matching=candidates.filter(x=>[x.firstAgentName,x.secondAgentName].includes("WB-Lab-ClueRoyal-v0"));
const selected=[...new Map([...matching.slice(0,4),...candidates.slice(0,3)].map(x=>[x.gameId,x])).values()].slice(0,6);
const counts={},sample=[],seen=new Set();
for(const g of selected){
 const data=await get("/games/"+g.gameId+"/spectate");
 for(const f of data.replayFrames||[])for(const p of [f.first,f.second])for(const c of p?.board||[]){
  const k=JSON.stringify(c.keywords??null);
  counts[k]=(counts[k]||0)+1;
  const key=JSON.stringify([c.cardId,c.keywords,c.kwMod,c.abilitiesLost]);
  if(seen.has(key))continue;seen.add(key);
  if(sample.length<150)sample.push(Object.fromEntries(Object.entries(c).filter(([key])=>/^(cardId|name|type|keywords|kwMod|isEvolved|isSuperEvolved|abilitiesLost|tempStealth|.*keyword.*|.*drain.*|.*ward.*|.*barrier.*|.*ability.*)$/i.test(key))));
 }
}
console.log("REPLAY_KEYWORD_VALUES",JSON.stringify(counts));
console.log("REPLAY_CARD_SAMPLE",JSON.stringify(sample));
