import { formatMoney, formatSigned } from "./money";

export type BoardPlayer = {
  id: string;
  name: string;
  color: string;
  buyInCents: number;
  finalCents: number;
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

/** Rankings only. No payments and no secrets. */
export function leaderboardShareText(players: BoardPlayer[], when: string): string {
  const lines = [`Home Game • ${when}`, ""];
  for (const player of rankPlayers(players)) {
    lines.push(`${player.rank}. ${player.name} ${formatSigned(player.netCents)}`);
    lines.push(`   in ${formatMoney(player.buyInCents)} · out ${formatMoney(player.finalCents)}`);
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
