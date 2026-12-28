/** Missing on older saved games means the night was played for real money. */
export function isRealMoney(game: { realMoney?: boolean } | null | undefined): boolean {
  return game?.realMoney !== false;
}

/** Play-money amounts use the same units as cash, without a dollar sign. */
export function formatPoints(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const body = frac === 0 ? String(whole) : `${whole}.${frac.toString().padStart(2, "0")}`;
  return cents < 0 ? `\u2212${body}` : body;
}

export function formatStake(cents: number, realMoney: boolean): string {
  return realMoney ? formatMoney(cents) : `${formatPoints(cents)} pts`;
}

export function formatSignedStake(cents: number, realMoney: boolean): string {
  if (realMoney) return formatSigned(cents);
  if (cents > 0) return `+${formatPoints(cents)} pts`;
  if (cents < 0) return `\u2212${formatPoints(Math.abs(cents))} pts`;
  return "0 pts";
}

/** Every amount in the app is an integer number of cents. */

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const dollars = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${sign}$${dollars}.${frac.toString().padStart(2, "0")}`;
}

/** +$12.50 / −$10.00 / $0.00 — the minus is U+2212, matching the mockups. */
export function formatSigned(cents: number): string {
  if (cents > 0) return `+${formatMoney(cents)}`;
  if (cents < 0) return `\u2212${formatMoney(Math.abs(cents))}`;
  return formatMoney(0);
}

/**
 * Parse a dollar string the host typed. ".1" is 10 cents, "1." is 100, "5" is
 * 500. A leading $ and thousands commas are ignored. More than two decimal
 * places is rejected so a float is never rounded into the wrong cent.
 */
export function parseDollarsToCents(input: string): number | null {
  const t = input.trim().replace(/[$,]/g, "").replace(/^\u2212/, "-");
  const neg = t.startsWith("-");
  const body = neg ? t.slice(1) : t;
  if (!body || body === "." || !/\d/.test(body)) return null;
  if (!/^(\d+)?(\.\d{0,2})?$/.test(body)) return null;
  const [dollars = "0", frac = ""] = body.split(".");
  const cents = Number(dollars || "0") * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return neg ? -cents : cents;
}

const BB_FRACTIONS: Record<string, string> = {
  "1/2": "½",
  "1/3": "⅓",
  "2/3": "⅔",
  "1/4": "¼",
  "3/4": "¾",
  "1/5": "⅕",
  "2/5": "⅖",
  "3/5": "⅗",
  "4/5": "⅘",
  "1/6": "⅙",
  "5/6": "⅚",
  "1/8": "⅛",
  "3/8": "⅜",
  "5/8": "⅝",
  "7/8": "⅞",
};

/** "= 100 big blinds", or null when there is no big blind. */
export function buyInBigBlinds(buyInCents: number, bbCents: number): string | null {
  if (!Number.isFinite(bbCents) || bbCents <= 0 || !Number.isFinite(buyInCents)) return null;
  const raw = buyInCents / bbCents;
  const whole = Math.round(raw);
  const text = Math.abs(raw - whole) < 0.05 ? String(whole) : (Math.round(raw * 10) / 10).toFixed(1);
  const n = Number(text);
  return `= ${text} big blind${n === 1 ? "" : "s"}`;
}

/** "Small blind is ½ BB, big blind is 1 BB", or null when there is no big blind. */
export function smallBlindOfBigBlind(sbCents: number, bbCents: number): string | null {
  if (!Number.isFinite(bbCents) || bbCents <= 0 || !Number.isFinite(sbCents) || sbCents < 0) return null;
  return `Small blind is ${bbMultiple(sbCents, bbCents)} BB, big blind is 1 BB`;
}

function bbMultiple(part: number, whole: number): string {
  const p = Math.max(0, Math.trunc(part));
  const w = Math.trunc(whole);
  if (w <= 0) return "0";
  if (p === 0) return "0";
  const divisor = gcd(p, w);
  const num = p / divisor;
  const den = w / divisor;
  if (num === den) return "1";
  const mark = BB_FRACTIONS[`${num}/${den}`];
  if (mark) return mark;
  if (den <= 8 && num < den * 4) return `${num}/${den}`;
  const raw = p / w;
  const nearest = Math.round(raw);
  if (Math.abs(raw - nearest) < 0.05) return String(nearest);
  return (Math.round(raw * 10) / 10).toFixed(1);
}

export function blindSetupLine(buyInCents: number, sbCents: number, bbCents: number): string {
  const base = `Buy-in ${formatMoney(buyInCents)} · Blinds ${formatMoney(sbCents)}/${formatMoney(bbCents)}`;
  const buy = buyInBigBlinds(buyInCents, bbCents);
  const blinds = smallBlindOfBigBlind(sbCents, bbCents);
  return [base, buy, blinds].filter(Boolean).join("\n");
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

export function clampCents(cents: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(cents)));
}
