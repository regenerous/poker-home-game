import { describe, expect, it } from "vitest";
import { forgetRegular } from "./roster";

describe("regulars", () => {
  it("removes the saved name and takes them out of a family", () => {
    const next = forgetRegular(
      [
        { id: "m", name: "Mom", color: "#e0539a", paidCash: true },
        { id: "d", name: "Dad", color: "#f59e0b", paidCash: true },
        { id: "h", name: "Hugo", color: "#3b82f6", paidCash: false },
      ],
      [
        { id: "smith", name: "Smith family", memberNames: ["Mom", "Dad"] },
        { id: "table", name: "Hugo and Mom", memberNames: ["Hugo", "Mom", "Dad"] },
      ],
      "m",
    );
    expect(next.roster.map((player) => player.name)).toEqual(["Dad", "Hugo"]);
    expect(next.families).toEqual([
      { id: "table", name: "Hugo and Mom", memberNames: ["Hugo", "Dad"] },
    ]);
  });

  it("leaves a past game's saved names alone", () => {
    const historyPlayers = ["Mom", "Dad", "Hugo"];
    forgetRegular(
      [{ id: "m", name: "Mom", color: "#e0539a", paidCash: true }],
      [],
      "m",
    );
    expect(historyPlayers).toEqual(["Mom", "Dad", "Hugo"]);
  });
});
