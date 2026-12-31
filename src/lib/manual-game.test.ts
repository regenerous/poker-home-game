import { describe, expect, it } from "vitest";
import { bankrollSeries } from "./bankroll";
import { seatsFromSaved } from "./game";
import { buildManualGame, dateToSavedAt, manualGameError, manualNetSum } from "./manual-game";
import { settleWithFamilies } from "./settle";
import { standings } from "./standings";

const players = [
  { id: "h", name: "Hugo", color: "#3b82f6", netCents: 1500 },
  { id: "s", name: "Sarah", color: "#22c55e", netCents: -1500 },
];

describe("manual games", () => {
  it("counts in the matching standings view, including games and the average", () => {
    const game = buildManualGame({
      id: "hand",
      savedAt: dateToSavedAt("2026-12-20"),
      realMoney: true,
      players,
    });
    const rows = standings([game], "all", new Date("2026-12-31T12:00:00"), "real");
    expect(rows.find((row) => row.name === "Hugo")).toMatchObject({ netCents: 1500, games: 1 });
    expect(standings([game], "all", new Date("2026-12-31T12:00:00"), "play")).toEqual([]);
  });

  it("sorts into the bankroll by the game date", () => {
    const older = buildManualGame({ id: "old", savedAt: dateToSavedAt("2026-12-10"), realMoney: true, players });
    const newer = buildManualGame({
      id: "new",
      savedAt: dateToSavedAt("2026-12-20"),
      realMoney: true,
      players: [
        { id: "h", name: "Hugo", color: "#3b82f6", netCents: -500 },
        { id: "s", name: "Sarah", color: "#22c55e", netCents: 500 },
      ],
    });
    expect(bankrollSeries([newer, older], "Hugo", "all").map((point) => point.cumulativeCents)).toEqual([1500, 1000]);
  });

  it("settles from the entered nets and allows an unbalanced night", () => {
    const game = buildManualGame({
      id: "hand",
      savedAt: dateToSavedAt("2026-12-20"),
      realMoney: true,
      players: [{ id: "h", name: "Hugo", color: "#3b82f6", netCents: 800 }],
    });
    expect(manualNetSum(players)).toBe(0);
    expect(manualGameError(players, "2026-12-20")).toBeNull();
    expect(manualGameError([], "2026-12-20")).toBe("Add at least one player.");
    const settlement = settleWithFamilies(seatsFromSaved(game), []);
    expect(settlement.payments.map((payment) => payment.amountCents)).toEqual([800]);
    const balanced = buildManualGame({ id: "ok", savedAt: dateToSavedAt("2026-12-20"), realMoney: false, players });
    expect(settleWithFamilies(seatsFromSaved(balanced), []).payments.map((payment) => payment.amountCents)).toEqual([1500]);
  });
});
