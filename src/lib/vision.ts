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

/**
 * Cheapest current vision model. grok-4.3 reads images and is $1.25 / $2.50
 * per 1M input / output tokens. grok-4.5, 4.6, and 4.7 are $2 / $6.
 * Prices: https://docs.grok.com/developers/pricing (8 Dec 2026).
 * Model page: https://docs.grok.com/developers/models/grok-4.3
 */
export const GROK_VISION_MODEL = "grok-4.3";

export const VISION_MODELS = [
  { id: "grok-4.3", label: "Grok 4.3", inputPerMillion: 1.25, outputPerMillion: 2.5 },
  { id: "grok-4.5", label: "Grok 4.5", inputPerMillion: 2, outputPerMillion: 6 },
  { id: "grok-4.6", label: "Grok 4.6", inputPerMillion: 2, outputPerMillion: 6 },
  { id: "grok-4.7", label: "Grok 4.7", inputPerMillion: 2, outputPerMillion: 6 },
] as const;

/** Enough for a short low-effort pass plus the JSON, not a long writeup. */
export const MAX_COUNT_TOKENS = 512;

export const PRICING_URL = "https://docs.grok.com/developers/pricing";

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

export type StackNote = {
  id: string;
  edges: number | null;
  count: number;
};

export type TokenUse = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  /** Estimated cents for this photo. Null when the response had no usage. */
  cents: number | null;
};

export type ChipCountRead = {
  counts: Record<string, number>;
  notes: string;
  stacks: StackNote[];
  confidence: number | null;
  flagged: string[];
  usage: TokenUse | null;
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
  "Shoot from a low side angle so each chip edge is visible, or spread stacks into piles of 5 or fewer.",
  "The top face is one chip, not an extra one.",
  "Use a plain background and keep shadows off the stacks.",
];

export function countPrompt(chips: VisionChip[]): string {
  const lines = chips.map((c) => `${c.id}: ${c.name}, printed ${c.label}, ${c.valueCents}¢, ${c.rim}`);
  return [
    "Count poker-chip stacks. JSON only. No prose.",
    "Chips (id: color, printed label, cents, rim):",
    ...lines,
    "Color first, then the printed label. 50 is not 5. Blue is printed 50.",
    "Count distinct side edges only. The top face is the top chip, not an extra chip.",
    "Ignore shadows, table seams, and rim highlights. If unsure, count fewer.",
    '{"stacks":[{"id":"blue","edges":4}],"counts":{"blue":4},"confidence":0.8}',
    "edges is the number of side edges seen. counts is the total per id.",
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
  const obj = parsed as { counts?: unknown; notes?: unknown; stacks?: unknown };
  const raw = obj.counts && typeof obj.counts === "object" ? (obj.counts as Record<string, unknown>) : null;
  const flagged: string[] = [];
  const stacks = readStacks(obj.stacks, chips, flagged);
  if (!raw && stacks.length === 0) {
    throw new VisionError(
      "bad",
      "The photo came back without chip counts. Enter them by hand.",
    );
  }
  const counts: Record<string, number> = {};
  for (const chip of chips) counts[chip.id] = 0;
  if (raw) {
    for (const [key, value] of Object.entries(raw)) {
      const chip = matchChip(key, chips);
      const n = asCount(value);
      if (!chip) {
        flagged.push(key);
        continue;
      }
      if (n !== null) counts[chip.id] = n;
    }
  } else {
    for (const stack of stacks) counts[stack.id] = (counts[stack.id] ?? 0) + stack.count;
  }
  const notes = [typeof obj.notes === "string" ? obj.notes.trim() : "", flagged.length ? `Ignored ${flagged.join(", ")}.` : ""]
    .filter(Boolean)
    .join(" ")
    .slice(0, 280);
  const confidence = asConfidence((obj as { confidence?: unknown }).confidence);
  return { counts, notes, stacks, confidence, flagged, usage: null };
}

export function readUsage(data: unknown, model: string): TokenUse | null {
  const usage = (data as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage || typeof usage !== "object") return null;
  const inputTokens = asCount(usage.prompt_tokens) ?? 0;
  const outputTokens = asCount(usage.completion_tokens) ?? 0;
  const totalTokens = asCount(usage.total_tokens) ?? inputTokens + outputTokens;
  const ticks = typeof usage.cost_in_usd_ticks === "number" ? usage.cost_in_usd_ticks : null;
  const cents = ticks !== null ? ticks / 1e8 : estimateCents(model, inputTokens, outputTokens);
  return { inputTokens, outputTokens, totalTokens, cents };
}

export function estimateCents(model: string, inputTokens: number, outputTokens: number): number | null {
  const row = VISION_MODELS.find((m) => m.id === model);
  if (!row) return null;
  return (inputTokens * row.inputPerMillion + outputTokens * row.outputPerMillion) / 10_000;
}

export function formatPhotoCost(cents: number): string {
  if (cents < 0.1) return `~${cents.toFixed(2)}¢`;
  if (cents < 10) return `~${cents.toFixed(1)}¢`;
  return `~${Math.round(cents)}¢`;
}

export function resolveVisionModel(stored: string | undefined): string {
  const id = (stored ?? "").trim();
  return VISION_MODELS.some((m) => m.id === id) ? id : GROK_VISION_MODEL;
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

export function buildCountRequest(opts: {
  endpoint: string;
  apiKey: string;
  dataUrl: string;
  chips: VisionChip[];
  model?: string;
}) {
  return {
    method: "POST" as const,
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": opts.apiKey.trim(),
    },
    body: {
      model: resolveVisionModel(opts.model),
      temperature: 0,
      reasoning_effort: "low",
      max_tokens: MAX_COUNT_TOKENS,
      messages: [
        {
          role: "system",
          content: "Reply with JSON only.",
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
  model?: string;
}): Promise<ChipCountRead> {
  const key = opts.apiKey.trim();
  if (!key) {
    throw new VisionError("nokey", "Add your xAI API key in Settings. It stays on this phone.");
  }
  const endpoint = opts.endpoint ?? resolveCountEndpoint(effectivePhotoProxy(opts.proxyUrl));
  if (!endpoint) {
    throw new VisionError("noproxy", MISSING_PROXY_MESSAGE);
  }
  const model = resolveVisionModel(opts.model);
  const request = buildCountRequest({ endpoint, apiKey: key, dataUrl: opts.dataUrl, chips: opts.chips, model });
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
  const read = parseChipCountResponse(text, opts.chips);
  read.usage = readUsage(data, model);
  return read;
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
  return (
    chips.find((c) => c.id.toLowerCase() === k) ??
    chips.find((c) => c.name.toLowerCase() === k || k.startsWith(`${c.name.toLowerCase()} `)) ??
    chips.find((c) => String(c.label) === k)
  );
}

function readStacks(raw: unknown, chips: VisionChip[], flagged: string[]): StackNote[] {
  if (!Array.isArray(raw)) return [];
  const stacks: StackNote[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as { id?: unknown; edges?: unknown; edgesSeen?: unknown; count?: unknown };
    const key = typeof row.id === "string" ? row.id : "";
    const chip = key ? matchChip(key, chips) : undefined;
    if (!chip) {
      if (key) flagged.push(key);
      continue;
    }
    const edges = asCount(row.edges ?? row.edgesSeen);
    const count = asCount(row.count) ?? edges;
    if (count === null) continue;
    stacks.push({ id: chip.id, edges, count });
  }
  return stacks;
}

function asConfidence(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.min(1, Math.max(0, n));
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
