import type { SavedGame } from "../types";

export type StandingRow = {
  name: string;
  color: string;
  netCents: number;
  games: number;
  buyInCents: number;
  finalCents: number;
  rank: number;
};

export function averageCents(netCents: number, games: number): number {
  if (games <= 0) return 0;
  const sign = netCents < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(netCents) / games);
}

export function sameLocalDay(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

export function standings(
  games: SavedGame[],
  mode: "tonight" | "all",
  now = new Date(),
  kind: "real" | "play" = "real",
): StandingRow[] {
  const mine = games.filter((game) => (kind === "play" ? game.realMoney === false : game.realMoney !== false));
  const list = mode === "tonight" ? mine.filter((g) => sameLocalDay(g.savedAt, now)) : mine;
  const map = new Map<string, StandingRow>();
  for (const game of list) {
    for (const p of game.players) {
      const key = p.name.trim().toLowerCase();
      const net = p.finalCents - p.buyInCents;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          name: p.name.trim(),
          color: p.color,
          netCents: net,
          games: 1,
          buyInCents: p.buyInCents,
          finalCents: p.finalCents,
          rank: 1,
        });
      } else {
        prev.netCents += net;
        prev.games += 1;
        prev.buyInCents += p.buyInCents;
        prev.finalCents += p.finalCents;
        prev.color = p.color;
        prev.name = p.name.trim();
      }
    }
  }
  const rows = [...map.values()].sort((a, b) => b.netCents - a.netCents || a.name.localeCompare(b.name));
  let rank = 1;
  return rows.map((row, index) => {
    if (index > 0 && row.netCents !== rows[index - 1].netCents) rank = index + 1;
    return { ...row, rank };
  });
}

/** Move one finished game between real money and play money. */
export function setSavedGameMoney(games: SavedGame[], id: string, realMoney: boolean): SavedGame[] {
  return games.map((game) => (game.id === id ? { ...game, realMoney } : game));
}

export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (sameLocalDay(iso, now)) return `Tonight, ${time}`;
  const day = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${day}, ${time}`;
}
