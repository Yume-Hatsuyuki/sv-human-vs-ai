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
