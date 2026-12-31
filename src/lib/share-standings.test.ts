import { describe, expect, it } from "vitest";
import { standingsShareHeight, standingsShareTitle } from "./share-standings";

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
});
