import { valueCents, type ChipSet } from "./chips";
import { buildStack, stackValue, type StackChip } from "./stacks";
import { formatMoney } from "./money";
import { countFromWeight } from "./weight";
import type { Game, GamePlayer, Rebuy, SavedGame, SnapChip } from "../types";
import type { Seat } from "./settle";

export function activeChips(game: Game, set: ChipSet): SnapChip[] {
  if (game.chips && game.step !== "setup" && game.step !== "stacks") return game.chips;
  return set.chips.map((c) => ({
    id: c.id,
    name: c.name,
    label: c.label,
    rim: c.rim,
    stripe: c.stripe,
    ink: c.ink,
    valueCents: valueCents(c.label, set.unit),
    owned: c.owned,
    included: c.included,
    weightCg: c.weightCg ?? null,
  }));
}

export function stackInputKey(game: Game, set: ChipSet): string {
  return JSON.stringify({
    buy: game.buyInCents,
    n: game.players.length,
    unit: set.unit,
    chips: set.chips.map((c) => [c.id, c.label, c.owned, c.included]),
  });
}

/** Opening stack plus every later rebuy that was another full buy-in. */
export function fullBuyIns(player: Pick<GamePlayer, "id" | "buyIns">, buyInCents: number, rebuys: Pick<Rebuy, "playerId" | "cents">[]): number {
  const extras = rebuys.filter((rebuy) => rebuy.playerId === player.id && rebuy.cents === buyInCents).length;
  return Math.max(0, player.buyIns) + extras;
}

export function playerInCents(
  player: Pick<GamePlayer, "id" | "buyIns"> & { stakeCents?: number | null },
  buyInCents: number,
  rebuys: Rebuy[],
): number {
  const extra = rebuys.filter((r) => r.playerId === player.id).reduce((s, r) => s + r.cents, 0);
  const base = player.stakeCents != null ? player.stakeCents : Math.max(0, player.buyIns) * buyInCents;
  return base + extra;
}

export function potCents(game: Pick<Game, "players" | "buyInCents" | "rebuys">): number {
  return game.players.reduce((s, p) => s + playerInCents(p, game.buyInCents, game.rebuys), 0);
}

export function cashCollectedCents(game: Pick<Game, "players" | "buyInCents" | "rebuys">): number {
  return game.players.filter((p) => p.paidCash).reduce((s, p) => s + playerInCents(p, game.buyInCents, game.rebuys), 0);
}

/**
 * Dollar total to keep when the host switches into By $.
 * A typed total stays put if the chip and weight fields were never filled in,
 * so a quick look at another mode does not wipe it.
 */
export function dollarsForTotalMode(player: GamePlayer, chips: SnapChip[]): number {
  const fromMode = playerStackCents(player, chips);
  const noChips = chips.every((c) => (player.chipCounts?.[c.id] ?? 0) === 0);
  const noWeight = chips.every((c) => (player.chipWeights?.[c.id] ?? 0) === 0);
  if (fromMode === 0 && player.totalCents > 0 && noChips && noWeight) return player.totalCents;
  return fromMode;
}

export function playerStackCents(player: GamePlayer, chips: SnapChip[]): number {
  if (player.countMode === "total") return Math.max(0, Math.trunc(player.totalCents));
  if (player.countMode === "weight") {
    return chips.reduce((sum, c) => {
      if (!c.weightCg) return sum;
      const pile = player.chipWeights?.[c.id] ?? 0;
      return sum + countFromWeight(pile, c.weightCg).count * c.valueCents;
    }, 0);
  }
  return chips.reduce((s, c) => s + (player.chipCounts[c.id] ?? 0) * c.valueCents, 0);
}

export function countedCents(game: Game, chips: SnapChip[]): number {
  return game.players.reduce((s, p) => s + playerStackCents(p, chips), 0);
}

export function isCashedOut(player: { cashedOutAt?: string | null }): boolean {
  return !!player.cashedOutAt;
}

/** Chips already walked off the table with players who left early. */
export function cashedOutCents(game: Pick<Game, "players" | "buyInCents" | "rebuys">, chips: SnapChip[]): number {
  return game.players.filter((p) => isCashedOut(p)).reduce((s, p) => s + playerStackCents(p, chips), 0);
}

/** What the players still sitting should add up to. */
export function tableTargetCents(game: Pick<Game, "players" | "buyInCents" | "rebuys">, chips: SnapChip[]): number {
  return potCents(game) - cashedOutCents(game, chips);
}

export function countedOnTable(game: Pick<Game, "players" | "buyInCents" | "rebuys">, chips: SnapChip[]): number {
  return game.players.filter((p) => !isCashedOut(p)).reduce((s, p) => s + playerStackCents(p, chips), 0);
}

/** Colors that went out in the opening deal. */
export function dealtColorIds(stack: Record<string, number> | null | undefined): string[] {
  return Object.entries(stack ?? {})
    .filter(([, count]) => count > 0)
    .map(([id]) => id);
}

/** Colors to show while counting: the opening deal, plus any added later tonight. */
export function visibleCountChips(chips: SnapChip[], stack: Record<string, number> | null | undefined, extraIds: string[] | undefined): SnapChip[] {
  const show = new Set([...dealtColorIds(stack), ...(extraIds ?? [])]);
  return chips.filter((chip) => show.has(chip.id)).sort((a, b) => a.valueCents - b.valueCents || a.name.localeCompare(b.name));
}

export function hiddenCountChips(chips: SnapChip[], stack: Record<string, number> | null | undefined, extraIds: string[] | undefined): SnapChip[] {
  const show = new Set(visibleCountChips(chips, stack, extraIds).map((chip) => chip.id));
  return chips.filter((chip) => !show.has(chip.id)).sort((a, b) => a.valueCents - b.valueCents || a.name.localeCompare(b.name));
}

/** How many of one color this player is claiming. A dollar total has no per-color count. */
export function playerColorCount(player: GamePlayer, chip: SnapChip): number {
  if (player.countMode === "total") return 0;
  if (player.countMode === "weight") {
    if (!chip.weightCg) return 0;
    return countFromWeight(player.chipWeights?.[chip.id] ?? 0, chip.weightCg).count;
  }
  return player.chipCounts[chip.id] ?? 0;
}

/** Colors whose combined count is more than the box holds. A color-up past what was dealt is fine. */
export function colorsOverOwned(players: GamePlayer[], chips: SnapChip[]): { id: string; name: string; counted: number; owned: number }[] {
  return chips.flatMap((chip) => {
    const counted = players.reduce((sum, player) => sum + playerColorCount(player, chip), 0);
    return counted > chip.owned ? [{ id: chip.id, name: chip.name, counted, owned: chip.owned }] : [];
  });
}

export function seatsFromGame(game: Game, chips: SnapChip[]): Seat[] {
  return game.players.map((p) => ({
    id: p.id,
    name: p.name,
    paidCash: p.paidCash,
    buyInCents: playerInCents(p, game.buyInCents, game.rebuys),
    finalCents: playerStackCents(p, chips),
  }));
}

/** The record written to standings. Same stack value the count and settle screens show. */
export function savedPlayers(game: Game, chips: SnapChip[]): SavedGame["players"] {
  return game.players.map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    paidCash: p.paidCash,
    buyInCents: playerInCents(p, game.buyInCents, game.rebuys),
    finalCents: playerStackCents(p, chips),
    buyIns: fullBuyIns(p, game.buyInCents, game.rebuys),
    joinedLate: !!p.joinedAt,
    cashedOutAt: p.cashedOutAt ?? null,
  }));
}

export function seatsFromSaved(game: SavedGame): Seat[] {
  return game.players.map((p) => ({
    id: p.id,
    name: p.name,
    paidCash: p.paidCash,
    buyInCents: p.buyInCents,
    finalCents: p.finalCents,
  }));
}

/** Chips already out of the box. Starters took the opening stack; late joiners took what was handed over. */
export function chipsDealt(
  players: Pick<GamePlayer, "openingChips">[],
  stack: Record<string, number> | null,
  rebuys: Rebuy[],
): Record<string, number> {
  const dealt: Record<string, number> = {};
  const add = (id: string, n: number) => {
    dealt[id] = (dealt[id] ?? 0) + n;
  };
  for (const player of players) {
    const chips = player.openingChips ?? stack ?? {};
    for (const [id, n] of Object.entries(chips)) add(id, n);
  }
  for (const rebuy of rebuys) {
    for (const [id, n] of Object.entries(rebuy.chips ?? {})) add(id, n);
  }
  return dealt;
}

/** Chips of each color still in the box. */
export function chipsRemaining(
  chips: SnapChip[],
  players: Pick<GamePlayer, "openingChips">[],
  stack: Record<string, number> | null,
  rebuys: Rebuy[],
): Record<string, number> {
  const dealt = chipsDealt(players, stack, rebuys);
  const left: Record<string, number> = {};
  for (const chip of chips) left[chip.id] = Math.max(0, chip.owned - (dealt[chip.id] ?? 0));
  return left;
}

export type HandoffSuggestion = {
  counts: Record<string, number>;
  /** The suggested chips add up to the amount and fit in the box. */
  exact: boolean;
  /** Colors the full-box stack wanted, and the box no longer has. */
  shortNames: string[];
};

/**
 * A starting stack for one player, built only from chips still in the box.
 * When that exact stack does not exist, the counts are the full-box stack
 * clamped to what is left, and `shortNames` lists the colors that ran out.
 */
export function suggestHandoff(amountCents: number, chips: SnapChip[], left: Record<string, number>): HandoffSuggestion {
  const toStack = (ownedFor: (chip: SnapChip) => number, included: (chip: SnapChip) => boolean): StackChip[] =>
    chips.map((chip) => ({
      id: chip.id,
      name: chip.name,
      label: chip.label,
      valueCents: chip.valueCents,
      owned: Math.max(0, ownedFor(chip)),
      included: included(chip),
    }));
  const available = toStack(
    (chip) => left[chip.id] ?? 0,
    (chip) => chip.included && chip.valueCents > 0 && (left[chip.id] ?? 0) > 0,
  );
  const fit = buildStack(amountCents, 1, available);
  if (fit.ok) return { counts: fit.counts, exact: true, shortNames: [] };

  const ideal = buildStack(
    amountCents,
    1,
    toStack(
      (chip) => chip.owned,
      (chip) => chip.included && chip.valueCents > 0 && chip.owned > 0,
    ),
  );
  const counts: Record<string, number> = {};
  const shortNames: string[] = [];
  for (const chip of chips) {
    const want = ideal.ok ? (ideal.counts[chip.id] ?? 0) : 0;
    const have = Math.max(0, left[chip.id] ?? 0);
    counts[chip.id] = Math.min(want, have);
    if (want > have) shortNames.push(chip.name);
  }
  return { counts, exact: false, shortNames };
}

export function handoffWarning(shortNames: string[], amountCents: number): string {
  if (shortNames.length === 0) return `Can't make ${formatMoney(amountCents)} with the chips left.`;
  return `Box is short on ${joinNames(shortNames)}. Pick other chips.`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function handoffStatus(totalCents: number, amountCents: number): { tone: "short" | "over" | "ok"; label: string } {
  const gap = totalCents - amountCents;
  if (gap === 0) return { tone: "ok", label: `${formatMoney(totalCents)} of ${formatMoney(amountCents)} ✓` };
  if (gap < 0) return { tone: "short", label: `${formatMoney(-gap)} short` };
  return { tone: "over", label: `${formatMoney(gap)} over` };
}

export function handoffValue(counts: Record<string, number>, chips: SnapChip[]): number {
  return stackValue(counts, chips);
}

export function handoffFits(counts: Record<string, number>, left: Record<string, number>): boolean {
  return Object.entries(counts).every(([id, n]) => n >= 0 && n <= (left[id] ?? 0));
}
