import type { SavedGame } from "../types";

export type ManualPlayer = {
  id: string;
  name: string;
  color: string;
  netCents: number;
};

/** A hand-entered night stores each player's net as the final amount, with no buy-in. */
export function buildManualGame(input: {
  id: string;
  savedAt: string;
  realMoney: boolean;
  players: ManualPlayer[];
}): SavedGame {
  return {
    id: input.id,
    savedAt: input.savedAt,
    buyInCents: 0,
    sbCents: 0,
    bbCents: 0,
    realMoney: input.realMoney,
    manual: true,
    startedAt: input.savedAt,
    endedAt: input.savedAt,
    families: [],
    players: input.players.map((player) => ({
      id: player.id,
      name: player.name.trim(),
      color: player.color,
      paidCash: false,
      buyInCents: 0,
      finalCents: Math.trunc(player.netCents),
      buyIns: 1,
    })),
  };
}

export function manualNetSum(players: { netCents: number }[]): number {
  return players.reduce((sum, player) => sum + Math.trunc(player.netCents), 0);
}

export function manualGameError(players: { name: string }[], date: string): string | null {
  if (!date) return "Pick a date.";
  if (players.length < 1) return "Add at least one player.";
  const names = players.map((player) => player.name.trim().toLowerCase());
  if (names.some((name) => !name)) return "Every player needs a name.";
  if (new Set(names).size !== names.length) return "Two players have the same name.";
  return null;
}

/** Noon local time keeps a picked calendar day from sliding into the day before. */
export function dateToSavedAt(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0).toISOString();
}

export function savedAtToDate(iso: string): string {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
