import type { GameFamily, SavedGame } from "../types";

export type SavedPlayer = SavedGame["players"][number];

/** Chips bought in versus chips counted, the same balance the live settle screen checks. */
export function savedGameBalance(game: Pick<SavedGame, "players">): {
  potCents: number;
  countedCents: number;
  balanced: boolean;
} {
  const potCents = game.players.reduce((sum, player) => sum + player.buyInCents, 0);
  const countedCents = game.players.reduce((sum, player) => sum + player.finalCents, 0);
  return { potCents, countedCents, balanced: potCents === countedCents };
}

export function savedGameEditError(game: SavedGame): string | null {
  if (game.players.length < 2) return "Keep at least two players.";
  const names = game.players.map((player) => player.name.trim().toLowerCase());
  if (names.some((name) => !name)) return "Every player needs a name.";
  if (new Set(names).size !== names.length) return "Two players have the same name.";
  const balance = savedGameBalance(game);
  if (!balance.balanced) return "Chip counts don't match the buy-ins.";
  return null;
}

/** Keep the original id, date, and money mode. Drop family members who are no longer in the game. */
export function applySavedGameEdit(original: SavedGame, draft: SavedGame): SavedGame {
  const ids = new Set(draft.players.map((player) => player.id));
  return {
    ...draft,
    id: original.id,
    savedAt: original.savedAt,
    realMoney: original.realMoney,
    startedAt: original.startedAt,
    endedAt: original.endedAt,
    players: draft.players.map((player) => ({
      ...player,
      name: player.name.trim(),
      buyInCents: Math.max(0, Math.trunc(player.buyInCents)),
      finalCents: Math.max(0, Math.trunc(player.finalCents)),
      buyIns: Math.max(1, Math.trunc(player.buyIns ?? 1)),
    })),
    families: pruneFamilies(draft.families ?? original.families ?? [], ids),
  };
}

export function replaceSavedGame(history: SavedGame[], next: SavedGame): SavedGame[] {
  return history.map((game) => (game.id === next.id ? next : game));
}

/** Keep players who are still in the game, and keep each player in at most one family. */
export function pruneFamilies(families: GameFamily[], ids: Set<string>): GameFamily[] {
  const used = new Set<string>();
  return families.flatMap((family) => {
    const memberIds = family.memberIds.filter((id) => ids.has(id) && !used.has(id));
    for (const id of memberIds) used.add(id);
    if (memberIds.length < 2) return [];
    return [{ ...family, name: family.name.trim() || "Family", memberIds }];
  });
}
