import { copyFileSync } from "node:fs";
copyFileSync("node_modules/jsqr/dist/jsQR.js", "public/qr.js");
copyFileSync("node_modules/jsqr/LICENSE", "public/jsQR-LICENSE.txt");
import { readFileSync, writeFileSync } from "node:fs";
const relay = process.env.RELAY_URL?.trim().replace(/\/$/, "");
if (relay || process.env.REQUIRE_RELAY === "true") {
  if (
    !relay ||
    !/^https:\/\/sv-human-vs-ai\.[a-z0-9-]+\.workers\.dev$/.test(relay)
  )
    throw Error("Missing or unexpected Worker deployment URL");
  const file = "public/index.html";
  const html = readFileSync(file, "utf8").replaceAll(
    "http://127.0.0.1:37961",
    relay,
  );
  writeFileSync(file, html);
}
