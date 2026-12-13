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
 * Parse a dollar string the host typed. Rejects anything past hundredths so
 * we never round a float into the wrong cent.
 */
export function parseDollarsToCents(input: string): number | null {
  const t = input.trim().replace(/^\$/, "").replace(/^\u2212/, "-");
  const neg = t.startsWith("-");
  const body = neg ? t.slice(1) : t;
  if (!/^\d+(\.\d{0,2})?$/.test(body)) return null;
  const [dollars, frac = ""] = body.split(".");
  const cents = Number(dollars) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return neg ? -cents : cents;
}

export function clampCents(cents: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(cents)));
}
