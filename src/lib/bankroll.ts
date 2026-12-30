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
