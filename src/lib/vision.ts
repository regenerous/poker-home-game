/**
 * Photo chip counting.
 *
 * api.x.ai does not allow browser calls (the CORS preflight is rejected).
 * The phone POSTs the picture to a Cloudflare Worker. The worker reads the
 * key from X-Api-Key, forwards the JSON body to
 * https://api.x.ai/v1/chat/completions, and returns that response unchanged.
 * The key stays on the phone.
 *
 * grok-4.7 accepts images and returns text. Docs:
 * https://docs.grok.com/developers/model-capabilities/legacy/chat-completions
 */

export const GROK_VISION_MODEL = "grok-4.7";

/** Baked in at build time from VITE_PHOTO_PROXY_URL. Empty when unset. */
export const BUILT_IN_PROXY_URL = (import.meta.env.VITE_PHOTO_PROXY_URL ?? "").trim();

export const MISSING_PROXY_MESSAGE =
  "Add the photo proxy URL in Settings. Photo counting needs the Cloudflare worker, and it isn't set.";

export type VisionChip = {
  id: string;
  name: string;
  label: number;
  valueCents: number;
  rim: string;
};

export type ChipCountRead = {
  counts: Record<string, number>;
  notes: string;
};

export class VisionError extends Error {
  code: "nokey" | "noproxy" | "network" | "auth" | "api" | "bad";
  constructor(code: VisionError["code"], message: string) {
    super(message);
    this.code = code;
    this.name = "VisionError";
  }
}

export const PHOTO_TIPS = [
  "Spread the chips out so stacks stay short.",
  "Shoot from above, at a slight angle.",
  "Keep every chip in frame on a plain background.",
];

export function countPrompt(chips: VisionChip[]): string {
  const lines = chips.map(
    (c) =>
      `- id "${c.id}", name ${c.name}, printed ${c.label}, worth ${c.valueCents} cents, rim ${c.rim}`,
  );
  return [
    "Count the physical poker chips in this photo.",
    "Only these chips exist:",
    ...lines,
    "",
    "Reply with JSON only, no markdown, in this shape:",
    '{"counts":{"<id>":0}, "notes":"what you are unsure about"}',
    "",
    "Rules:",
    "- counts are non-negative integers, with one key per chip id listed above",
    "- count every chip of that color, including short stacks and single chips",
    "- if a color is not in the photo, use 0",
    "- do not invent colors that are not in the list",
    "- if a stack is partly hidden, give your best count and say so in notes",
  ].join("\n");
}

export function parseChipCountResponse(text: string, chips: VisionChip[]): ChipCountRead {
  let parsed: unknown;
  try {
    parsed = extractJson(text);
  } catch {
    throw new VisionError(
      "bad",
      "The photo came back in a form I couldn't read. Enter the counts by hand.",
    );
  }
  if (!parsed || typeof parsed !== "object") {
    throw new VisionError(
      "bad",
      "The photo came back in a form I couldn't read. Enter the counts by hand.",
    );
  }
  const obj = parsed as { counts?: unknown; notes?: unknown };
  const raw = obj.counts && typeof obj.counts === "object" ? (obj.counts as Record<string, unknown>) : null;
  if (!raw) {
    throw new VisionError(
      "bad",
      "The photo came back without chip counts. Enter them by hand.",
    );
  }
  const counts: Record<string, number> = {};
  for (const chip of chips) counts[chip.id] = 0;
  for (const [key, value] of Object.entries(raw)) {
    const chip = matchChip(key, chips);
    const n = asCount(value);
    if (chip && n !== null) counts[chip.id] = n;
  }
  const notes = typeof obj.notes === "string" ? obj.notes.trim().slice(0, 280) : "";
  return { counts, notes };
}

/** A saved URL wins. An empty setting uses the URL baked in at build time. */
export function effectivePhotoProxy(stored: string | undefined, builtIn = BUILT_IN_PROXY_URL): string {
  return (stored ?? "").trim() || builtIn.trim();
}

/**
 * The worker listens on POST /count-chips. A host pasted as the worker
 * origin gets that path. A URL that already ends in /count-chips is used
 * as given.
 */
export function resolveCountEndpoint(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const path = url.pathname.replace(/\/+$/, "");
  if (!path.endsWith("/count-chips")) url.pathname = `${path}/count-chips`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function buildCountRequest(opts: { endpoint: string; apiKey: string; dataUrl: string; chips: VisionChip[] }) {
  return {
    method: "POST" as const,
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": opts.apiKey.trim(),
    },
    body: {
      model: GROK_VISION_MODEL,
      temperature: 0,
      messages: [
        {
          role: "system",
          content: "You count physical poker chips in a photo and reply with JSON only.",
        },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: opts.dataUrl, detail: "high" } },
            { type: "text", text: countPrompt(opts.chips) },
          ],
        },
      ],
    },
  };
}

export async function countChipsFromPhoto(opts: {
  apiKey: string;
  dataUrl: string;
  chips: VisionChip[];
  /** Saved setting. Empty uses the build-time proxy URL. */
  proxyUrl?: string;
  /** Full endpoint, used by tests. Wins over proxyUrl. */
  endpoint?: string;
}): Promise<ChipCountRead> {
  const key = opts.apiKey.trim();
  if (!key) {
    throw new VisionError("nokey", "Add your xAI API key in Settings. It stays on this phone.");
  }
  const endpoint = opts.endpoint ?? resolveCountEndpoint(effectivePhotoProxy(opts.proxyUrl));
  if (!endpoint) {
    throw new VisionError("noproxy", MISSING_PROXY_MESSAGE);
  }
  const request = buildCountRequest({ endpoint, apiKey: key, dataUrl: opts.dataUrl, chips: opts.chips });
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: request.method,
      headers: request.headers,
      body: JSON.stringify(request.body),
    });
  } catch {
    throw new VisionError("network", "Couldn't reach the counter. Check your connection and try again.");
  }

  if (!res.ok) {
    throw new VisionError(res.status === 401 || res.status === 403 ? "auth" : "api", await friendlyFailure(res));
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new VisionError("bad", "The counter sent back something that wasn't a result. Enter the counts by hand.");
  }
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  const text = messageText(content);
  if (!text) {
    throw new VisionError("bad", "The counter didn't return a count. Enter the chips by hand.");
  }
  return parseChipCountResponse(text, opts.chips);
}

/** Shrink a camera photo before it leaves the phone. */
export async function downscaleImage(file: Blob, maxEdge = 1280, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    bitmap.close?.();
  }
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(unfenced.slice(start, end + 1));
    throw new Error("no json");
  }
}

function matchChip(key: string, chips: VisionChip[]): VisionChip | undefined {
  const k = key.trim().toLowerCase();
  return chips.find(
    (c) => c.id.toLowerCase() === k || c.name.toLowerCase() === k || String(c.label) === k,
  );
}

function asCount(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(5000, Math.round(n));
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
}

async function friendlyFailure(res: Response): Promise<string> {
  if (res.status === 401 || res.status === 403) return "The API key was rejected. Check it in Settings.";
  if (res.status === 429) return "The counter is busy. Wait a moment and try again.";
  if (res.status === 413) return "That photo is too big. Move closer, or enter the counts by hand.";
  let detail = "";
  try {
    const body = (await res.json()) as { error?: { message?: string } | string };
    const msg = typeof body.error === "string" ? body.error : body.error?.message;
    if (msg && msg.length < 140 && !/sk-|xai-|bearer/i.test(msg)) detail = ` ${msg}`;
  } catch {
    /* ignore */
  }
  return `The counter couldn't finish.${detail} Try again, or enter the counts by hand.`;
}
