import { describe, expect, it } from "vitest";
import { bankrollSeries, bankrollTicks } from "./bankroll";
import type { SavedGame } from "../types";

const game = (id: string, savedAt: string, hugoFinal: number, realMoney: boolean | undefined = true): SavedGame => ({
  id,
  savedAt,
  buyInCents: 2000,
  sbCents: 10,
  bbCents: 25,
  realMoney,
  players: [
    { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false, buyInCents: 2000, finalCents: hugoFinal },
    { id: "m", name: "Mom", color: "#e0539a", paidCash: false, buyInCents: 2000, finalCents: 4000 - hugoFinal },
  ],
});

describe("bankroll series", () => {
  it("adds each game in date order", () => {
    const games = [
      game("later", "2026-12-20T22:00:00.000Z", 1500),
      game("earlier", "2026-12-13T22:00:00.000Z", 2500),
    ];
    expect(bankrollSeries(games, "Hugo", "all").map((point) => [point.gameId, point.cumulativeCents])).toEqual([
      ["earlier", 500],
      ["later", 0],
    ]);
  });

  it("uses only the standings view's games", () => {
    const now = new Date(2026, 11, 21, 21, 0, 0);
    const games = [
      game("cash", new Date(2026, 11, 21, 20, 0, 0).toISOString(), 2500, true),
      game("play", new Date(2026, 11, 21, 20, 30, 0).toISOString(), 1000, false),
      game("old", new Date(2026, 11, 13, 20, 0, 0).toISOString(), 3000, true),
    ];
    expect(bankrollSeries(games, "Hugo", "tonight", now, "real").map((point) => point.gameId)).toEqual(["cash"]);
    expect(bankrollSeries(games, "Hugo", "all", now, "play").map((point) => point.cumulativeCents)).toEqual([-1000]);
  });

  it("follows an edited final count", () => {
    const games = [game("night", "2026-12-21T22:00:00.000Z", 2500)];
    const edited = [{ ...games[0], players: games[0].players.map((player) => (player.id === "h" ? { ...player, finalCents: 1000 } : { ...player, finalCents: 3000 })) }];
    expect(bankrollSeries(edited, "Hugo", "all")[0]?.cumulativeCents).toBe(-1000);
  });

  it("uses round dollar ticks and keeps the zero line", () => {
    expect(bankrollTicks(-200, 1600)).toEqual([-500, 0, 500, 1000, 1500, 2000]);
    expect(bankrollTicks(0, 600)).toContain(0);
    expect(bankrollTicks(-2000, -400).every((tick, index, ticks) => index === 0 || tick - ticks[index - 1] === ticks[1] - ticks[0])).toBe(true);
  });

  it("keeps a single game as one point", () => {
    expect(bankrollSeries([game("only", "2026-12-21T22:00:00.000Z", 2600)], "hugo", "all")).toEqual([
      { gameId: "only", savedAt: "2026-12-21T22:00:00.000Z", netCents: 600, cumulativeCents: 600 },
    ]);
  });
});
