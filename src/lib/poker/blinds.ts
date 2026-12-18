/** Standard home-game and tournament levels, in cents. */
export const BLIND_LEVELS: { sb: number; bb: number }[] = [
  { sb: 5, bb: 10 },
  { sb: 10, bb: 25 },
  { sb: 25, bb: 50 },
  { sb: 50, bb: 100 },
  { sb: 100, bb: 200 },
  { sb: 200, bb: 500 },
  { sb: 500, bb: 1000 },
  { sb: 1000, bb: 2000 },
  { sb: 2500, bb: 5000 },
  { sb: 5000, bb: 10000 },
  { sb: 10000, bb: 20000 },
  { sb: 20000, bb: 40000 },
  { sb: 50000, bb: 100000 },
];

/**
 * Move both blinds together. Up goes to the next standard level above the
 * current big blind, or doubles once the chart runs out. Down goes to the
 * next standard level below.
 */
export function stepBlinds(sbCents: number, bbCents: number, direction: 1 | -1): { sb: number; bb: number } {
  const sb = Math.max(0, Math.trunc(sbCents));
  const bb = Math.max(0, Math.trunc(bbCents));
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

export function canLowerBlinds(bbCents: number): boolean {
  const bb = Math.max(0, Math.trunc(bbCents));
  return BLIND_LEVELS.some((level) => level.bb < bb);
}

/**
 * Chips already in the middle when a hand is dealt, and what the hero owes
 * to continue. Everyone else faces the big blind. The small blind completes
 * it. The big blind can check.
 */
export function openingMoney(sbCents: number, bbCents: number, position: string): { pot: number; toCall: number } {
  const sb = Math.max(0, Math.trunc(sbCents));
  const bb = Math.max(0, Math.trunc(bbCents));
  const pot = sb + bb;
  if (position === "BB") return { pot, toCall: 0 };
  if (position === "SB" || position === "BTN/SB") return { pot, toCall: Math.max(0, bb - sb) };
  return { pot, toCall: bb };
}
