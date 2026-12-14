import { copyFileSync } from "node:fs";
copyFileSync("node_modules/jsqr/dist/jsQR.js", "public/qr.js");
copyFileSync("node_modules/jsqr/LICENSE", "public/jsQR-LICENSE.txt");
import { readFileSync, writeFileSync } from "node:fs";
import { relayOrigin } from "./relay.mjs";
const relay = relayOrigin(process.env);
if (relay) {
  const file = "public/index.html";
  const html = readFileSync(file, "utf8").replaceAll(
    "http://127.0.0.1:37961",
    relay,
  );
  writeFileSync(file, html);
}

// Version every frontend dependency together, avoiding a stale JS/CSS mix
// when GitHub Pages is updated. Keep local source files usable without a build.
import { createHash } from "node:crypto";
const version = (process.env.GITHUB_SHA || createHash("sha256")
  .update(readFileSync("public/app.js"))
  .update(readFileSync("public/core.js"))
  .update(readFileSync("public/voices.js"))
  .update(readFileSync("public/battle-presentation.js"))
  .update(readFileSync("public/voices.json"))
  .update(readFileSync("public/style.css")).digest("hex")).slice(0,16);
const htmlPath="public/index.html", appPath="public/app.js";
writeFileSync(htmlPath,readFileSync(htmlPath,"utf8")
  .replace(/(href|src)="(style\.css|app\.js|qr\.js)(?:\?v=[a-f0-9]+)?"/g,
    (_,attr,path)=>attr+'="'+path+'?v='+version+'"'));
writeFileSync(appPath,readFileSync(appPath,"utf8")
  .replace(/"\.\/core\.js(?:\?v=[a-f0-9]+)?"/g,'"./core.js?v='+version+'"')
  .replace(/"\.\/cards\.json(?:\?v=[a-f0-9]+)?"/g,'"./cards.json?v='+version+'"')
  .replace(/"\.\/voices\.js(?:\?v=[a-f0-9]+)?"/g,'"./voices.js?v='+version+'"')
  .replace(/"\.\/voices\.json(?:\?v=[a-f0-9]+)?"/g,'"./voices.json?v='+version+'"')
  .replace(/"\.\/battle-presentation\.js(?:\?v=[a-f0-9]+)?"/g,'"./battle-presentation.js?v='+version+'"'));
const voicePath="public/voices.js";
writeFileSync(voicePath,readFileSync(voicePath,"utf8")
  .replace(/"\.\/core\.js(?:\?v=[a-f0-9]+)?"/g,'"./core.js?v='+version+'"'));
const scenePath="public/battle-presentation.js";
writeFileSync(scenePath,readFileSync(scenePath,"utf8")
  .replace(/"\.\/core\.js(?:\?v=[a-f0-9]+)?"/g,'"./core.js?v='+version+'"'));
console.log("Frontend asset version:",version);
