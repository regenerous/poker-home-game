import { afterEach, describe, expect, it, vi } from "vitest";
import { canLowerBlinds, loadBlinds, openingMoney, sanitizeBlinds, stepBlinds } from "./blinds";
import { parseCards } from "./cards";
import { decide } from "./decide";

describe("blind levels", () => {
  it("walks whole-chip levels and doubles past the top", () => {
    let level = { sb: 1, bb: 2 };
    const seen = ["1/2"];
    for (let i = 0; i < 9; i += 1) {
      level = stepBlinds(level.sb, level.bb, 1);
      seen.push(`${level.sb}/${level.bb}`);
    }
    expect(seen).toEqual([
      "1/2",
      "2/5",
      "5/10",
      "10/20",
      "25/50",
      "50/100",
      "100/200",
      "200/400",
      "500/1000",
      "1000/2000",
    ]);
    expect(stepBlinds(1000, 2000, 1)).toEqual({ sb: 2000, bb: 4000 });
    expect(stepBlinds(5, 10, -1)).toEqual({ sb: 2, bb: 5 });
    expect(stepBlinds(1, 2, -1)).toEqual({ sb: 1, bb: 2 });
    expect(canLowerBlinds(2)).toBe(false);
    expect(canLowerBlinds(5)).toBe(true);
  });

  it("steps a custom big blind to the next whole level", () => {
    expect(stepBlinds(3, 7, 1)).toEqual({ sb: 5, bb: 10 });
    expect(stepBlinds(3, 7, -1)).toEqual({ sb: 2, bb: 5 });
  });

  it("turns saved fractional and cent blinds into whole chips", () => {
    expect(sanitizeBlinds(0.1, 0.25)).toEqual({ sb: 10, bb: 20 });
    expect(sanitizeBlinds(10, 25)).toEqual({ sb: 10, bb: 20 });
    expect(sanitizeBlinds(500, 1000)).toEqual({ sb: 500, bb: 1000 });
    expect(sanitizeBlinds(5, 10)).toEqual({ sb: 5, bb: 10 });
    expect(sanitizeBlinds(1, 2)).toEqual({ sb: 1, bb: 2 });
    expect(sanitizeBlinds(7, 15)).toEqual({ sb: 7, bb: 15 });
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
      removeItem: (key: string) => saved.delete(key),
    });
    localStorage.setItem("homegame.decisions.blinds", JSON.stringify({ sb: 0.25, bb: 0.5 }));
    expect(loadBlinds()).toEqual({ sb: 10, bb: 20 });
    localStorage.removeItem("homegame.decisions.blinds");
    expect(loadBlinds({ sb: 10, bb: 25 })).toEqual({ sb: 10, bb: 20 });
    localStorage.setItem("homegame.decisions.blinds", JSON.stringify({ sb: 5, bb: 10 }));
    expect(loadBlinds()).toEqual({ sb: 10, bb: 20 });
    localStorage.setItem("homegame.decisions.blinds", JSON.stringify({ sb: 5, bb: 10, v: 2 }));
    expect(loadBlinds()).toEqual({ sb: 5, bb: 10 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });
});

describe("opening pot", () => {
  it("posts both blinds and charges the hero for the seat they are in", () => {
    expect(openingMoney(5, 10, "UTG")).toEqual({ pot: 15, toCall: 10 });
    expect(openingMoney(5, 10, "BTN")).toEqual({ pot: 15, toCall: 10 });
    expect(openingMoney(5, 10, "SB")).toEqual({ pot: 15, toCall: 5 });
    expect(openingMoney(5, 10, "BB")).toEqual({ pot: 15, toCall: 0 });
    expect(openingMoney(1, 2, "BTN/SB")).toEqual({ pot: 3, toCall: 1 });
    expect(openingMoney(100, 200, "CO")).toEqual({ pot: 300, toCall: 200 });
  });

  it("sizes an unopened preflop raise at 3 big blinds", () => {
    const raised = decide({
      street: "preflop",
      hole: parseCards("As Ks"),
      board: [],
      potCents: 15,
      toCallCents: 0,
      position: "BTN",
      activePlayers: 6,
      bbCents: 10,
      seed: 4,
    });
    expect(raised.ready && raised.action).toBe("RAISE");
    if (raised.ready) {
      expect(raised.amountCents).toBe(30);
      expect(raised.title).toBe("RAISE to 30");
      expect(raised.detail).not.toContain("$");
    }
  });
});
