import { formatMoney, formatSigned, formatSignedStake, formatStake } from "./money";

export type BoardPlayer = {
  id: string;
  name: string;
  color: string;
  buyInCents: number;
  finalCents: number;
  /** Full buy-ins, including rebuys that match the buy-in. */
  buyIns?: number;
  joinedLate?: boolean;
  cashedOutAt?: string | null;
};

export type RankedPlayer = BoardPlayer & {
  netCents: number;
  /** Competition rank: a tie shares the place, and the next place skips. */
  rank: number;
};

export function rankPlayers(players: BoardPlayer[]): RankedPlayer[] {
  const sorted = [...players].sort((a, b) => b.finalCents - b.buyInCents - (a.finalCents - a.buyInCents) || a.name.localeCompare(b.name));
  let rank = 1;
  return sorted.map((player, index) => {
    const netCents = player.finalCents - player.buyInCents;
    if (index > 0) {
      const prev = sorted[index - 1];
      if (netCents !== prev.finalCents - prev.buyInCents) rank = index + 1;
    }
    return { ...player, netCents, rank };
  });
}

export function boardDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function rankMarker(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return String(rank);
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "2 buy-ins • cashed out 9:42 PM" or "1 buy-in • joined late". */
export function resultDetail(player: Pick<BoardPlayer, "buyIns" | "joinedLate" | "cashedOutAt">): string {
  const count = Math.max(1, player.buyIns ?? 1);
  const parts = [`${count} buy-in${count === 1 ? "" : "s"}`];
  if (player.cashedOutAt) parts.push(`cashed out ${clockTime(player.cashedOutAt)}`);
  else if (player.joinedLate) parts.push("joined late");
  return parts.join(" • ");
}

export function formatResultWhen(date: Date): string {
  const day = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} at ${time}`;
}

export function formatDuration(start: Date, end: Date): string {
  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours <= 0) return `${rest}m`;
  return `${hours}h ${rest}m`;
}

export function resultMeta(buyInCents: number, startedAt: Date | null, endedAt: Date, realMoney = true): string {
  const buyIn = `${realMoney ? formatMoney(buyInCents) : formatStake(buyInCents, false)} buy-in`;
  if (!startedAt) return buyIn;
  return `${buyIn} • ${formatDuration(startedAt, endedAt)}`;
}

/** Rankings only. No payments and no secrets. */
export function leaderboardShareText(players: BoardPlayer[], when: string, realMoney = true): string {
  const lines = [realMoney ? "Home Game • Final Results" : "Home Game • Final Results • Play money", when, ""];
  for (const player of rankPlayers(players)) {
    const mark = player.rank <= 3 ? rankMarker(player.rank) : String(player.rank);
    lines.push(`${mark} ${player.name} ${realMoney ? formatSigned(player.netCents) : formatSignedStake(player.netCents, false)}`);
    lines.push(`   ${resultDetail(player)} · bought in: ${realMoney ? formatMoney(player.buyInCents) : formatStake(player.buyInCents, false)}`);
  }
  return lines.join("\n");
}

export function cashOutLine(seat: { name: string; paidCash: boolean; buyInCents: number; finalCents: number }): string {
  const net = seat.finalCents - seat.buyInCents;
  if (seat.paidCash) {
    if (seat.finalCents > 0) return `Bank pays ${seat.name} ${formatMoney(seat.finalCents)} cash for the chips they turned in.`;
    return `${seat.name} cashed out $0.00. The bank keeps the ${formatMoney(seat.buyInCents)} buy-in.`;
  }
  if (net > 0) return `${seat.name} is up ${formatMoney(net)}. That settles with the table at the end.`;
  if (net < 0) return `${seat.name} is down ${formatMoney(-net)}. That settles with the table at the end.`;
  return `${seat.name} broke even. Nothing to settle.`;
}
