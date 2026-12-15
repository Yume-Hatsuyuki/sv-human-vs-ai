#!/usr/bin/env node
import {readFileSync,writeFileSync} from "node:fs";
function inventory(s){
 const methods=new Set(["get","post","put","delete","patch","head","options","trace"]);
 const schemas=s.components?.schemas||{};
 const operations=Object.entries(s.paths||{}).flatMap(([path,def])=>Object.entries(def).filter(([m])=>methods.has(m)).map(([m,o])=>({method:m.toUpperCase(),path,id:o.operationId,security:o.security??s.security??[],parameters:[...(def.parameters||[]),...(o.parameters||[])],request:o.requestBody??null,responses:o.responses,summary:o.summary,description:o.description})));
 function fields(n,def,branch=""){
  const f=Object.entries(def.properties||{}).map(([key,schema])=>({name:key,branch,required:(def.required||[]).includes(key),schema}));
  for(const k of ["anyOf","oneOf","allOf"])for(const [i,sub] of (def[k]||[]).entries())f.push(...fields(n,sub,branch+"/"+k+"/"+i));
  return f;
 }
 return {openapi:s.openapi,version:s.info?.version,pathCount:Object.keys(s.paths||{}).length,operationCount:operations.length,schemaCount:Object.keys(schemas).length,operations,schemas:Object.fromEntries(Object.entries(schemas).map(([n,d])=>[n,{fields:fields(n,d),schema:d}]))};
}
function diff(a,b,path=""){
 if(JSON.stringify(a)===JSON.stringify(b))return [];
 if(a===undefined)return [{kind:"added",path,after:b}];
 if(b===undefined)return [{kind:"removed",path,before:a}];
 if(a&&b&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b)){
  return [...new Set([...Object.keys(a),...Object.keys(b)])].sort().flatMap(k=>diff(a[k],b[k],path+"/"+k.replace(/~/g,"~0").replace(/\//g,"~1")));
 }
 return [{kind:"changed",path,before:a,after:b}];
}
const [mode,a,b]=process.argv.slice(2);
const read=p=>JSON.parse(readFileSync(p,"utf8"));
if(mode==="inventory"&&a){
 const result=JSON.stringify(inventory(read(a)),null,2)+"\n";
 if(b)writeFileSync(b,result);else process.stdout.write(result);
}else if(mode==="diff"&&a&&b){
 const changes=diff(read(a),read(b));
 console.log(JSON.stringify({count:changes.length,changes},null,2));
 if(changes.length)process.exitCode=1;
}else{
 console.error("Usage: node scripts/api-contract.mjs inventory <openapi.json> [output.json] | diff <old.json> <new.json>");
 process.exitCode=2;
}
