import { describe, expect, it } from "vitest";
import { paintStandings, standingsShareHeight, standingsShareTitle } from "./share-standings";
import type { StandingRow } from "./standings";

function row(partial: Pick<StandingRow, "name" | "rank" | "netCents">): StandingRow {
  return {
    color: "#111",
    games: 1,
    buyInCents: 2000,
    finalCents: 2000 + partial.netCents,
    ...partial,
  };
}

describe("standings share image", () => {
  it("titles the current view and date", () => {
    const when = new Date(2026, 11, 31);
    expect(standingsShareTitle("real", "all", when)).toContain("Real money");
    expect(standingsShareTitle("real", "all", when)).toContain("All-time");
    expect(standingsShareTitle("play", "tonight", when)).toContain("Play money");
    expect(standingsShareTitle("play", "tonight", when)).toContain("Tonight");
  });

  it("grows with the number of players", () => {
    expect(standingsShareHeight(3)).toBeGreaterThan(standingsShareHeight(1));
  });

  it("paints medals for the top three ranks and numbers after a tie", () => {
    const drawn: { text: string; font: string }[] = [];
    const ctx = {
      fillStyle: "",
      font: "",
      textAlign: "left",
      fillRect() {},
      beginPath() {},
      moveTo() {},
      arcTo() {},
      closePath() {},
      fill() {},
      fillText(text: string) {
        drawn.push({ text, font: this.font });
      },
    };
    paintStandings(
      ctx as unknown as CanvasRenderingContext2D,
      [
        row({ name: "Ada", rank: 1, netCents: 1000 }),
        row({ name: "Bea", rank: 1, netCents: 1000 }),
        row({ name: "Di", rank: 3, netCents: 0 }),
        row({ name: "Cy", rank: 4, netCents: -1000 }),
      ],
      "real",
      "all",
      new Date(2026, 11, 31),
    );
    const marks = drawn.filter((item) => ["🥇", "🥈", "🥉", "4"].includes(item.text));
    expect(marks.map((item) => item.text)).toEqual(["🥇", "🥇", "🥉", "4"]);
    expect(marks[0]?.font).toContain("Apple Color Emoji");
    expect(marks[1]?.font).toContain("Apple Color Emoji");
    expect(marks[2]?.font).toContain("Apple Color Emoji");
    expect(marks[3]?.font).not.toContain("Apple Color Emoji");
  });
});
