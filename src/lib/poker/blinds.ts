/** Chip counts, not dollars. */
export const BLIND_LEVELS: { sb: number; bb: number }[] = [
  { sb: 1, bb: 2 },
  { sb: 2, bb: 5 },
  { sb: 5, bb: 10 },
  { sb: 10, bb: 20 },
  { sb: 25, bb: 50 },
  { sb: 50, bb: 100 },
  { sb: 100, bb: 200 },
  { sb: 200, bb: 400 },
  { sb: 500, bb: 1000 },
  { sb: 1000, bb: 2000 },
];

export const DEFAULT_BLINDS = { sb: 10, bb: 20 };

const BLINDS_KEY = "homegame.decisions.blinds";

/** Older Decisions builds stored these as cents ($0.10/$0.25 lived as 10/25). */
const LEGACY_CENT_LEVELS = [
  [5, 10],
  [10, 25],
  [25, 50],
  [50, 100],
  [100, 200],
  [200, 500],
  [500, 1000],
  [1000, 2000],
  [2500, 5000],
  [5000, 10000],
  [10000, 20000],
  [20000, 40000],
  [50000, 100000],
];

export function formatChips(amount: number): string {
  if (!Number.isFinite(amount)) return "0";
  return String(Math.max(0, Math.trunc(amount)));
}

export function stepBlinds(sbChips: number, bbChips: number, direction: 1 | -1): { sb: number; bb: number } {
  const sb = Math.max(0, Math.trunc(sbChips));
  const bb = Math.max(0, Math.trunc(bbChips));
  if (direction > 0) {
    const next = BLIND_LEVELS.find((level) => level.bb > bb);
    if (next) return { sb: next.sb, bb: next.bb };
    const doubled = Math.max(bb * 2, bb + 1);
    return { sb: sb > 0 ? sb * 2 : Math.round(doubled / 2), bb: doubled };
  }
  const prev = [...BLIND_LEVELS].reverse().find((level) => level.bb < bb);
  if (prev) return { sb: prev.sb, bb: prev.bb };
  return { sb, bb };
}

export function canLowerBlinds(bbChips: number): boolean {
  const bb = Math.max(0, Math.trunc(bbChips));
  return BLIND_LEVELS.some((level) => level.bb < bb);
}

export function openingMoney(sbChips: number, bbChips: number, position: string): { pot: number; toCall: number } {
  const sb = Math.max(0, Math.trunc(sbChips));
  const bb = Math.max(0, Math.trunc(bbChips));
  const pot = sb + bb;
  if (position === "BB") return { pot, toCall: 0 };
  if (position === "SB" || position === "BTN/SB") return { pot, toCall: Math.max(0, bb - sb) };
  return { pot, toCall: bb };
}

function isChipLevel(sb: number, bb: number): boolean {
  return BLIND_LEVELS.some((level) => level.sb === sb && level.bb === bb);
}

function isLegacyCentPair(sb: number, bb: number): boolean {
  return LEGACY_CENT_LEVELS.some(([small, big]) => small === sb && big === bb);
}

/** Whole chip counts. Fractional dollars and old cent pairs become a real level. */
export function sanitizeBlinds(sb: unknown, bb: unknown): { sb: number; bb: number } {
  const small = typeof sb === "number" ? sb : Number(sb);
  const big = typeof bb === "number" ? bb : Number(bb);
  if (!Number.isFinite(small) || !Number.isFinite(big) || small <= 0 || big <= 0) return { ...DEFAULT_BLINDS };
  if (!Number.isInteger(small) || !Number.isInteger(big)) return { ...DEFAULT_BLINDS };
  if (isChipLevel(small, big)) return { sb: small, bb: big };
  if (isLegacyCentPair(small, big)) {
    if (small % 100 === 0 && big % 100 === 0 && isChipLevel(small / 100, big / 100)) {
      return { sb: small / 100, bb: big / 100 };
    }
    return { ...DEFAULT_BLINDS };
  }
  return { sb: small, bb: big };
}

export function loadBlinds(storedCents?: { sb: number; bb: number } | null): { sb: number; bb: number } {
  try {
    const raw = localStorage.getItem(BLINDS_KEY);
    if (raw) {
      const data = JSON.parse(raw) as { sb?: unknown; bb?: unknown; v?: unknown };
      if (data?.v !== 2 && Number(data?.sb) === 5 && Number(data?.bb) === 10) return { sb: 10, bb: 20 };
      return sanitizeBlinds(data?.sb, data?.bb);
    }
  } catch {
    /* a bad save falls through to the cash-game blinds, then the default */
  }
  if (storedCents) {
    const fromGame = sanitizeBlinds(storedCents.sb, storedCents.bb);
    if (fromGame.sb === 5 && fromGame.bb === 10) return { sb: 10, bb: 20 };
    return fromGame;
  }
  return { ...DEFAULT_BLINDS };
}

export function saveBlinds(sb: number, bb: number) {
  try {
    const clean = sanitizeBlinds(sb, bb);
    localStorage.setItem(BLINDS_KEY, JSON.stringify({ ...clean, v: 2 }));
  } catch {
    /* private mode still keeps the blinds for this visit */
  }
}

