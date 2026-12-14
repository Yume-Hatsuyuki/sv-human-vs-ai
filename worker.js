// No stored credentials. Only forward the Arena operations used by the client.
// Fallback origin for a Worker deployed without ALLOWED_ORIGIN set.
const DEFAULT_ORIGIN = "https://yume-hatsuyuki.github.io";
const routes = new Map([
  [
    "DELETE",
    /^\/api\/deck\/user-key\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,
  ],
  ["GET", /^\/api\/(agent\/user-key|deck\/user-key|games\/[\da-f-]+\/(state|spectate))$/],
  [
    "POST",
    /^\/api\/(agent\/user-key|deck\/user-key|join-game|matchmaking\/[\w-]+|games\/[\da-f-]+\/action)$/,
  ],
  ["PUT", /^\/api\/agent\/user-key\/\d+$/],
]);

// ALLOWED_ORIGIN is a comma-separated allow-list of bare HTTPS origins, so a
// fork or a custom Pages domain can be configured without touching the source.
// Malformed values throw instead of silently widening CORS.
function allowedOrigins(value) {
  const entries = String(value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!entries.length) return [DEFAULT_ORIGIN];
  return entries.map((entry) => {
    let url;
    try {
      url = new URL(entry);
    } catch {
      throw Error("ALLOWED_ORIGIN 必须是 HTTPS 裸源，例如 https://user.github.io");
    }
    if (
      url.protocol !== "https:" ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    )
      throw Error("ALLOWED_ORIGIN 必须是 HTTPS 裸源，例如 https://user.github.io");
    return url.origin;
  });
}

export default {
  async fetch(request, env) {
    let origins;
    try {
      origins = allowedOrigins(env?.ALLOWED_ORIGIN);
    } catch (error) {
      return new Response(error.message, { status: 500 });
    }
    const { headers, method } = request;
    const origin = headers.get("Origin");
    if (!origins.includes(origin)) return new Response(null, { status: 403 });
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
      "Access-Control-Allow-Headers": "Content-Type, X-Api-Key, X-Agent-Index",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    const fail = (status, message) =>
      Response.json({ message }, { status, headers: cors });
    const url = new URL(request.url);
    const verb =
      method === "OPTIONS"
        ? headers.get("Access-Control-Request-Method")
        : method;
    const ownerLookup=/^\/api\/agents\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/games$/i.test(url.pathname)&&url.search==="?pageSize=1";
    const publicRead=verb==="GET" && (ownerLookup||(url.pathname==="/api/games" && (!url.search||url.search==="?status=finished")) || (/^\/api\/games\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/spectate$/i.test(url.pathname) && !url.search));
    if (!publicRead && (url.search || !routes.get(verb)?.test(url.pathname)))
      return fail(404, "不支持此请求");
    if (method === "OPTIONS")
      return new Response(null, { headers: cors, status: 204 });
    const key = headers.get("X-Api-Key");
    const index = headers.get("X-Agent-Index");
    if (!publicRead && !key?.startsWith("sva_user_"))
      return fail(401, "请使用 Arena 用户密钥");
    const upstream = { "Content-Type": "application/json" };
    if(!publicRead){upstream["X-Api-Key"]=key;if(index&&method!=="DELETE")upstream["X-Agent-Index"]=index;}
    let body;
    if (method === "POST" || method === "PUT") {
      if (!headers.get("Content-Type")?.startsWith("application/json"))
        return fail(415, "需要 JSON");
      if (+headers.get("Content-Length") > 16384) return fail(413, "请求过大");
      const reader = request.body?.getReader();
      const buffer = new Uint8Array(16384);
      let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.length > buffer.length) {
          await reader.cancel();
          return fail(413, "请求过大");
        }
        buffer.set(value, size);
        size += value.length;
      }
      body = buffer.slice(0, size);
    }
    try {
      const res = await fetch("https://api.sv-ai-arena.dev" + url.pathname + url.search, {
        method,
        headers: upstream,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (res.status >= 300 && res.status < 400)
        return fail(502, "已拒绝 Arena 重定向");
      if (res.status === 204)
        return new Response(null, { status: 204, headers: cors });
      const data = await res.json();
      return new Response(
        JSON.stringify(data, (k, v) => (k === "apiKey" ? undefined : v)),
        {
          status: res.status,
          headers: {
            ...cors,
            "Content-Type": "application/json; charset=utf-8",
          },
        },
      );
    } catch {
      return fail(502, "Arena 暂时无法访问，请稍后重试");
    }
  },
};
