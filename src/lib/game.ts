import { valueCents, type ChipSet } from "./chips";
import type { Game, GamePlayer, SavedGame, SnapChip } from "../types";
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

export function potCents(game: Pick<Game, "players" | "buyInCents">): number {
  return game.players.reduce((s, p) => s + p.buyIns * game.buyInCents, 0);
}

export function cashCollectedCents(game: Pick<Game, "players" | "buyInCents">): number {
  return game.players.filter((p) => p.paidCash).reduce((s, p) => s + p.buyIns * game.buyInCents, 0);
}

export function playerStackCents(player: GamePlayer, chips: SnapChip[]): number {
  if (player.countMode === "total") return Math.max(0, Math.trunc(player.totalCents));
  return chips.reduce((s, c) => s + (player.chipCounts[c.id] ?? 0) * c.valueCents, 0);
}

export function countedCents(game: Game, chips: SnapChip[]): number {
  return game.players.reduce((s, p) => s + playerStackCents(p, chips), 0);
}

export function seatsFromGame(game: Game, chips: SnapChip[]): Seat[] {
  return game.players.map((p) => ({
    id: p.id,
    name: p.name,
    paidCash: p.paidCash,
    buyInCents: p.buyIns * game.buyInCents,
    finalCents: playerStackCents(p, chips),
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

export type Handoff = { chip: SnapChip; want: number; give: number };

/** Chips to push across for one more buy-in, given what's already on the table. */
export function rebuyHandoff(stack: Record<string, number>, chips: SnapChip[], buyIns: number[]): Handoff[] {
  const dealt = buyIns.reduce((s, n) => s + n, 0);
  return chips
    .filter((c) => (stack[c.id] ?? 0) > 0)
    .map((c) => {
      const want = stack[c.id] ?? 0;
      const left = Math.max(0, c.owned - want * dealt);
      return { chip: c, want, give: Math.min(want, left) };
    });
}
