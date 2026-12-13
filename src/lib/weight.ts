/** Weights are integer hundredths of a gram, so 13.50 g is 1350. */

export function formatGrams(cg: number): string {
  const sign = cg < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cg));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${sign}${whole}.${frac.toString().padStart(2, "0")}`;
}

export function parseGramsToCg(input: string): number | null {
  const t = input.trim().replace(/g$/i, "").trim();
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const cg = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cg)) return null;
  return cg;
}

/** Average a pile. Weighing 10 or 20 chips is steadier than weighing one. */
export function calibrateWeightCg(chipCount: number, totalCg: number): number | null {
  if (!Number.isInteger(chipCount) || chipCount <= 0) return null;
  if (!Number.isInteger(totalCg) || totalCg <= 0) return null;
  return Math.round(totalCg / chipCount);
}

export type WeightCount = {
  count: number;
  /** Distance from the nearest whole chip, in hundredths of a gram. */
  remainderCg: number;
  /** True when that leftover is more than a quarter of one chip. */
  uncertain: boolean;
};

export function countFromWeight(totalCg: number, perChipCg: number): WeightCount {
  const total = Math.max(0, Math.trunc(totalCg));
  const each = Math.trunc(perChipCg);
  if (each <= 0 || total === 0) return { count: 0, remainderCg: 0, uncertain: false };
  const count = Math.round(total / each);
  const remainderCg = Math.abs(total - count * each);
  return { count, remainderCg, uncertain: remainderCg * 4 > each };
}
