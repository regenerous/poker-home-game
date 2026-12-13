/**
 * Photo-count proxy. Browsers cannot call api.x.ai (the CORS preflight is
 * rejected), so the phone POSTs here and this worker forwards the body.
 *
 * The key arrives on X-Api-Key. It is copied onto Authorization for xAI
 * and then dropped. It is not logged, not stored, and not read from the
 * environment.
 *
 * Allowed callers: the GitHub Pages origin, and localhost for development.
 */

const UPSTREAM = "https://api.x.ai/v1/chat/completions";
const MAX_BYTES = 6_000_000;

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin");
    const allow = allowedOrigin(origin);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      if (!allow) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(allow) });
    }

    if (url.pathname !== "/count-chips") {
      return json(404, { error: "Not found" }, allow);
    }
    if (request.method !== "POST") {
      return json(405, { error: "Method not allowed" }, allow);
    }
    if (!allow) {
      return json(403, { error: "Origin not allowed" }, allow);
    }

    const apiKey = request.headers.get("X-Api-Key");
    if (!apiKey) return json(401, { error: "Missing API key" }, allow);

    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) return json(413, { error: "Image too large" }, allow);

    const raw = await request.text();
    if (raw.length > MAX_BYTES) return json(413, { error: "Image too large" }, allow);

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return json(400, { error: "Expected JSON" }, allow);
    }
    payload.stream = false;

    let upstream;
    try {
      upstream = await fetch(UPSTREAM, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    } catch {
      return json(502, { error: "Could not reach the counter" }, allow);
    }

    const text = await upstream.text();
    const headers = cors(allow);
    headers["Content-Type"] = upstream.headers.get("content-type") || "application/json";
    return new Response(text, { status: upstream.status, headers });
  },
};

function allowedOrigin(origin) {
  if (!origin) return null;
  if (origin === "https://regenerous.github.io") return origin;
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (local && (url.protocol === "http:" || url.protocol === "https:")) return origin;
  } catch {
    return null;
  }
  return null;
}

function cors(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Api-Key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(status, body, origin) {
  const headers = cors(origin);
  headers["Content-Type"] = "application/json";
  return new Response(JSON.stringify(body), { status, headers });
}
