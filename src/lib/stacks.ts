import { formatMoney } from "./money";

/**
 * Starting stacks.
 *
 * Everyone gets the same count of each included chip, and that stack must
 * equal the buy-in exactly. Two rules pick which exact stack:
 *
 * 1. Leave a rebuy reserve when it still allows an exact deal. We hold back
 *    up to 2 chips per player of each color (so a 5-handed table keeps 10 of
 *    that color in the box) and relax the hold-back one chip at a time if the
 *    buy-in cannot be made. Two is the most that still reproduces Hugo's
 *    approved $20 breakdown; holding back 3 forces a second pink.
 *
 * 2. Small chips first. From the highest denomination down, use the fewest
 *    chips of that color that still leave a remainder the smaller colors can
 *    make inside their caps. Large chips are only pulled in to cover what the
 *    small ones cannot, which keeps blinds payable in whites and reds.
 *
 * Worked example (cents, $20, 5 players, yellow excluded, reserve 2):
 *   caps per player: W18 R18 G8 B8 K8 P8
 *   pink  min 1 (smaller colors top out at $15.08) → remainder $15.00
 *   black min 8 → remainder $7.00
 *   blue  min 8 → remainder $3.00
 *   green min 8 → remainder $1.00
 *   red   min 17 → remainder $0.15
 *   white 15
 *   = 15 white, 17 red, 8 green, 8 blue, 8 black, 1 pink.
 */

export type StackChip = {
  id: string;
  name: string;
  label: number;
  valueCents: number;
  owned: number;
  included: boolean;
};

export type StackPlan =
  | {
      ok: true;
      counts: Record<string, number>;
      reservePerPlayer: number;
      totalCents: number;
      chipCount: number;
    }
  | {
      ok: false;
      maxCents: number;
      suggestion: string;
      /** Smallest excluded chip that would make this buy-in solvable. */
      includeChipId: string | null;
    };

const MAX_RESERVE_PER_PLAYER = 2;

export function perPlayerCap(owned: number, players: number, reservePerPlayer: number): number {
  if (players <= 0) return 0;
  return Math.max(0, Math.floor(owned / players) - reservePerPlayer);
}

/** Hard ceiling: this many per player uses every chip of that color and no more. */
export function maxPerPlayer(owned: number, players: number): number {
  if (players <= 0 || owned <= 0) return 0;
  return Math.floor(owned / players);
}

/**
 * Commit a typed per-player count.
 * Empty or non-numeric text keeps the previous count. A real number is clamped to 0..max.
 */
export function parseStackCount(raw: string, previous: number, max: number): number {
  const cap = Math.max(0, Math.trunc(max));
  const prior = Math.min(cap, Math.max(0, Math.trunc(previous) || 0));
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return prior;
  const n = Number(text);
  if (!Number.isSafeInteger(n)) return prior;
  return Math.min(cap, n);
}

type Item = StackChip & { cap: number };

export function buildStack(buyInCents: number, players: number, chips: StackChip[]): StackPlan {
  const buyIn = Math.trunc(buyInCents);
  if (players < 1 || buyIn <= 0) {
    return {
      ok: false,
      maxCents: 0,
      suggestion: "Add at least one player and a buy-in above $0.00.",
      includeChipId: null,
    };
  }

  for (let reserve = MAX_RESERVE_PER_PLAYER; reserve >= 0; reserve--) {
    const solved = solve(buyIn, players, chips, reserve);
    if (solved) {
      const chipCount = Object.values(solved).reduce((s, n) => s + n, 0);
      return { ok: true, counts: solved, reservePerPlayer: reserve, totalCents: buyIn, chipCount };
    }
  }

  const included = usable(chips);
  const maxCents = maxMakeable(withCaps(included, players, 0));
  const includeChipId = smallestHelpfulExcluded(buyIn, players, chips);
  return {
    ok: false,
    maxCents,
    includeChipId,
    suggestion: suggestionText(buyIn, maxCents, chips, includeChipId),
  };
}

export function stackValue(counts: Record<string, number>, chips: StackChip[]): number {
  return chips.reduce((s, c) => s + (counts[c.id] ?? 0) * c.valueCents, 0);
}

export function stackMoneyStatus(totalCents: number, buyInCents: number): { tone: "short" | "over" | "ok"; label: string } {
  const gap = totalCents - buyInCents;
  if (gap === 0) return { tone: "ok", label: "Matches buy-in ✓" };
  const money = formatMoney(Math.abs(gap));
  if (gap < 0) return { tone: "short", label: `${money} short` };
  return { tone: "over", label: `${money} over` };
}

export function chipsShort(counts: Record<string, number>, chips: StackChip[], players: number): StackChip[] {
  return chips.filter((c) => (counts[c.id] ?? 0) * players > c.owned);
}

function solve(buyIn: number, players: number, chips: StackChip[], reserve: number): Record<string, number> | null {
  const included = withCaps(usable(chips), players, reserve).sort(
    (a, b) => a.valueCents - b.valueCents || a.label - b.label || a.id.localeCompare(b.id),
  );
  const counts: Record<string, number> = {};
  for (const c of chips) counts[c.id] = 0;

  let remaining = buyIn;
  for (let i = included.length - 1; i >= 0; i--) {
    const chip = included[i];
    const smaller = included.slice(0, i);
    let chosen: number | null = null;
    for (let k = 0; k <= chip.cap; k++) {
      const rem = remaining - k * chip.valueCents;
      if (rem < 0) break;
      if (canMake(rem, smaller)) {
        chosen = k;
        break;
      }
    }
    if (chosen === null) return null;
    counts[chip.id] = chosen;
    remaining -= chosen * chip.valueCents;
  }
  return remaining === 0 ? counts : null;
}

function usable(chips: StackChip[]): StackChip[] {
  return chips.filter((c) => c.included && c.valueCents > 0 && c.owned > 0);
}

function withCaps(chips: StackChip[], players: number, reserve: number): Item[] {
  return chips.map((c) => ({ ...c, cap: perPlayerCap(c.owned, players, reserve) }));
}

/** Bounded coin-change. `chips` must already carry per-player caps. */
export function canMake(amount: number, chips: { valueCents: number; cap: number }[]): boolean {
  if (amount < 0) return false;
  if (amount === 0) return true;
  const dp = new Uint8Array(amount + 1);
  dp[0] = 1;
  for (const chip of chips) {
    if (chip.valueCents <= 0 || chip.cap <= 0) continue;
    for (let a = amount; a >= 0; a--) {
      if (!dp[a]) continue;
      const step = chip.valueCents;
      const maxK = Math.min(chip.cap, Math.floor((amount - a) / step));
      for (let k = 1; k <= maxK; k++) dp[a + k * step] = 1;
      if (dp[amount]) return true;
    }
  }
  return dp[amount] === 1;
}

function maxMakeable(items: Item[]): number {
  const sum = items.reduce((s, c) => s + Math.max(0, c.cap) * c.valueCents, 0);
  if (sum <= 0) return 0;
  // Home-game buy-ins sit far under this. Past it we report the window we searched.
  const limit = Math.min(sum, 2_000_000);
  const dp = new Uint8Array(limit + 1);
  dp[0] = 1;
  let max = 0;
  for (const chip of items) {
    if (chip.valueCents <= 0 || chip.cap <= 0) continue;
    const reached = max;
    for (let a = reached; a >= 0; a--) {
      if (!dp[a]) continue;
      const room = Math.min(chip.cap, Math.floor((limit - a) / chip.valueCents));
      for (let k = 1; k <= room; k++) {
        const nxt = a + k * chip.valueCents;
        if (!dp[nxt]) {
          dp[nxt] = 1;
          if (nxt > max) max = nxt;
        }
      }
    }
  }
  return max;
}

function smallestHelpfulExcluded(buyIn: number, players: number, chips: StackChip[]): string | null {
  const excluded = chips
    .filter((c) => !c.included && c.valueCents > 0 && c.owned > 0)
    .sort((a, b) => a.valueCents - b.valueCents || a.label - b.label);
  for (const chip of excluded) {
    const trial = chips.map((c) => (c.id === chip.id ? { ...c, included: true } : c));
    for (let reserve = MAX_RESERVE_PER_PLAYER; reserve >= 0; reserve--) {
      if (solve(buyIn, players, trial, reserve)) return chip.id;
    }
  }
  return null;
}

function suggestionText(buyIn: number, maxCents: number, chips: StackChip[], includeId: string | null): string {
  const parts: string[] = [];
  if (includeId) {
    const chip = chips.find((c) => c.id === includeId);
    if (chip) {
      parts.push(`Include ${chip.name} · printed ${chip.label} (${formatMoney(chip.valueCents)})`);
    }
  }
  if (maxCents > 0 && maxCents < buyIn) {
    const verb = parts.length ? "or lower" : "Lower";
    parts.push(`${verb} the buy-in to ${formatMoney(maxCents)}`);
  } else if (maxCents === 0) {
    parts.push("Add a smaller chip so the buy-in can be made exactly");
  } else if (!includeId && maxCents >= buyIn) {
    parts.push("The chip values have a gap at this buy-in — add a smaller chip");
  }
  if (!parts.length) return "This buy-in can't be made exactly with the chips in the box.";
  const text = parts.join(", ");
  return text.endsWith(".") ? text : `${text}.`;
}
