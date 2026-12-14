// Node.js 22+. Loopback-only adapter for Arena's browser CORS restrictions.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const local = "http://127.0.0.1:37961";
const allowed = new Set([local, "https://yume-hatsuyuki.github.io"]);
const paths = {
  DELETE:
    /^\/deck\/user-key\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,
  GET: /^\/(agent\/user-key|deck\/user-key|games\/[\da-f-]+\/(state|spectate))$/,
  POST: /^\/(agent\/user-key|deck\/user-key|join-game|matchmaking\/[\w-]+|games\/[\da-f-]+\/action)$/,
  PUT: /^\/agent\/user-key\/\d+$/,
};
createServer(async (req, res) => {
  const { origin, host } = req.headers;
  const finish = (status, data = "") => {
    res.writeHead(status);
    res.end(data);
  };
  if ("http://" + host !== local || (origin && !allowed.has(origin)))
    return finish(403);
  try {
    if (!req.url.startsWith("/api/")) {
      const file = req.url === "/" ? "index.html" : req.url.slice(1);
      if (
        !/^(index.html|style.css|app.js|core.js|cards.json|artworks.json|artwork-policy.json|qr.js|arena.mjs|card-cache-sw.js)$/.test(
          file,
        )
      )
        return finish(404);
      const content = await readFile(new URL(file, import.meta.url));
      res.setHeader(
        "Content-Type",
        { css: "text/css", html: "text/html", json: "application/json" }[
          file.split(".")[1]
        ] || "text/javascript",
      );
      return finish(200, content);
    }
    res.setHeader("Cache-Control", "no-store");
    if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "X-Api-Key,X-Agent-Index,Content-Type",
    );
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") return finish(204);
    const ownerLookup=/^\/api\/agents\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/games\?pageSize=1$/i.test(req.url);
    const publicRead=req.method==="GET" && (ownerLookup||req.url==="/api/games" || req.url==="/api/games?status=finished" || /^\/api\/games\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/spectate$/i.test(req.url));
    if (!publicRead && (!paths[req.method]?.test(req.url.slice(4)) || !req.headers["x-api-key"]))
      return finish(400);
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16384) return finish(413);
    }
    const headers = {"Content-Type":"application/json"};
    if(!publicRead){headers["X-Api-Key"]=req.headers["x-api-key"];if(req.method!=="DELETE"&&req.headers["x-agent-index"])headers["X-Agent-Index"]=req.headers["x-agent-index"];}
    const response = await fetch("https://api.sv-ai-arena.dev" + req.url, {
      headers,
      method: req.method,
      body: req.method === "DELETE" ? undefined : body || undefined,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 204) return finish(204);
    const data = await response.json();
    res.setHeader("Content-Type", "application/json");
    finish(
      response.status,
      JSON.stringify(data, (k, v) => (k === "apiKey" ? undefined : v)),
    );
  } catch {
    finish(502, "{}");
  }
}).listen(37961, "127.0.0.1", () =>
  console.log("Arena 连接已就绪。请保持此窗口开启，返回 Pages 进行连接。"),
);
