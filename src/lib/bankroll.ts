import { sameLocalDay } from "./standings";
import type { SavedGame } from "../types";

export type BankrollPoint = {
  gameId: string;
  savedAt: string;
  netCents: number;
  cumulativeCents: number;
};

/** Running net for one player, oldest saved game first. */
export function bankrollSeries(
  games: SavedGame[],
  playerName: string,
  mode: "tonight" | "all",
  now = new Date(),
  kind: "real" | "play" = "real",
): BankrollPoint[] {
  const key = playerName.trim().toLowerCase();
  const mine = games
    .filter((game) => (kind === "play" ? game.realMoney === false : game.realMoney !== false))
    .filter((game) => (mode === "tonight" ? sameLocalDay(game.savedAt, now) : true))
    .filter((game) => game.players.some((player) => player.name.trim().toLowerCase() === key))
    .slice()
    .sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id));

  let cumulative = 0;
  return mine.map((game) => {
    const player = game.players.find((row) => row.name.trim().toLowerCase() === key)!;
    const netCents = player.finalCents - player.buyInCents;
    cumulative += netCents;
    return { gameId: game.id, savedAt: game.savedAt, netCents, cumulativeCents: cumulative };
  });
}

/** Round dollar ticks covering the bankroll range, always including $0. */
export function bankrollTicks(minCents: number, maxCents: number): number[] {
  const low = Math.min(minCents, 0);
  const high = Math.max(maxCents, 0);
  const span = Math.max(100, high - low);
  const step = niceStep(span / 4);
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= end; value += step) ticks.push(value);
  if (!ticks.includes(0)) ticks.push(0);
  return ticks.sort((a, b) => a - b);
}

function niceStep(roughCents: number): number {
  const dollars = Math.max(1, roughCents / 100);
  const pow = 10 ** Math.floor(Math.log10(dollars));
  const n = dollars / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return Math.round(nice * pow * 100);
}
