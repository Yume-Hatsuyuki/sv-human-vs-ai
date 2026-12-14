export function relayOrigin({
  CLOUDFLARE_WORKER_URL,
  RELAY_URL,
  REQUIRE_RELAY,
}) {
  const custom = CLOUDFLARE_WORKER_URL?.trim();
  if (custom) {
    // Accept a bare hostname or HTTPS origin. Never interpolate arbitrary input into CSP.
    const host = custom
      .replace(/^https:\/\//i, "")
      .replace(/\/$/, "")
      .toLowerCase();
    if (
      host.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)
    )
      throw Error(
        "CLOUDFLARE_WORKER_URL must be an HTTPS domain without a path",
      );
    return "https://" + host;
  }
  const relay = RELAY_URL?.trim().replace(/\/$/, "");
  if (!relay && REQUIRE_RELAY !== "true") return null;
  if (
    !relay ||
    !/^https:\/\/sv-human-vs-ai\.[a-z0-9-]+\.workers\.dev$/.test(relay)
  )
    throw Error("Missing or unexpected Worker deployment URL");
  return relay;
}
