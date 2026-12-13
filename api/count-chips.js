/**
 * Same-origin proxy for photo chip counting.
 *
 * Browsers cannot call https://api.x.ai directly: since March 2026 the API
 * rejects the CORS preflight. This function forwards one chat-completions
 * request and nothing else.
 *
 * The key arrives on X-Api-Key from the phone (where the host typed it).
 * It is copied onto Authorization for xAI and then dropped. It is not
 * logged, not stored, and not read from the environment.
 */

const UPSTREAM = "https://api.x.ai/v1/chat/completions";
const MAX_BYTES = 6_000_000;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Api-Key");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    send(res, 405, { error: "Method not allowed" });
    return;
  }

  const keyHeader = req.headers["x-api-key"];
  const apiKey = Array.isArray(keyHeader) ? keyHeader[0] : keyHeader;
  if (!apiKey || typeof apiKey !== "string") {
    send(res, 401, { error: "Missing API key" });
    return;
  }

  let raw;
  try {
    raw = await readBody(req);
  } catch {
    send(res, 400, { error: "Could not read the request" });
    return;
  }
  if (raw.length > MAX_BYTES) {
    send(res, 413, { error: "Image too large" });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    send(res, 400, { error: "Expected JSON" });
    return;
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
    send(res, 502, { error: "Could not reach the counter" });
    return;
  }

  const text = await upstream.text();
  res.statusCode = upstream.status;
  res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
  res.end(text);
}

async function readBody(req) {
  if (req.body != null && req.body !== "") {
    if (typeof req.body === "string") return req.body;
    if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
    if (typeof req.body === "object") return JSON.stringify(req.body);
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}
