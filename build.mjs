import { copyFileSync } from "node:fs";
copyFileSync("node_modules/jsqr/dist/jsQR.js", "public/qr.js");
copyFileSync("node_modules/jsqr/LICENSE", "public/jsQR-LICENSE.txt");
