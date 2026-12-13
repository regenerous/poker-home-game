/** Typed chip count. Empty or junk keeps the previous value. A number is clamped to 0..max. */
export function parseChipCount(raw: string, previous: number, max = 500): number {
  const cap = Math.max(0, Math.trunc(max));
  const prior = Math.min(cap, Math.max(0, Math.trunc(previous) || 0));
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return prior;
  const n = Number(text);
  if (!Number.isSafeInteger(n)) return prior;
  return Math.min(cap, Math.max(0, n));
}
