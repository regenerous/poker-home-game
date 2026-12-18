import { describe, expect, it } from "vitest";
import { canLowerBlinds, openingMoney, stepBlinds } from "./blinds";
import { parseCards } from "./cards";
import { decide } from "./decide";

describe("blind levels", () => {
  it("walks the standard chart one big blind at a time", () => {
    let level = { sb: 5, bb: 10 };
    const seen = ["0.05/0.10"];
    for (let i = 0; i < 12; i += 1) {
      level = stepBlinds(level.sb, level.bb, 1);
      seen.push(`${level.sb / 100}/${level.bb / 100}`);
    }
    expect(seen).toEqual([
      "0.05/0.10",
      "0.1/0.25",
      "0.25/0.5",
      "0.5/1",
      "1/2",
      "2/5",
      "5/10",
      "10/20",
      "25/50",
      "50/100",
      "100/200",
      "200/400",
      "500/1000",
    ]);
    expect(stepBlinds(50000, 100000, 1)).toEqual({ sb: 100000, bb: 200000 });
    expect(stepBlinds(25, 50, -1)).toEqual({ sb: 10, bb: 25 });
    expect(stepBlinds(5, 10, -1)).toEqual({ sb: 5, bb: 10 });
    expect(canLowerBlinds(10)).toBe(false);
    expect(canLowerBlinds(25)).toBe(true);
  });

  it("jumps a custom big blind to the next standard level above it", () => {
    expect(stepBlinds(15, 40, 1)).toEqual({ sb: 25, bb: 50 });
    expect(stepBlinds(15, 40, -1)).toEqual({ sb: 10, bb: 25 });
  });
});

describe("opening pot", () => {
  it("posts both blinds and charges the hero for the seat they are in", () => {
    expect(openingMoney(10, 25, "UTG")).toEqual({ pot: 35, toCall: 25 });
    expect(openingMoney(10, 25, "BTN")).toEqual({ pot: 35, toCall: 25 });
    expect(openingMoney(10, 25, "SB")).toEqual({ pot: 35, toCall: 15 });
    expect(openingMoney(10, 25, "BB")).toEqual({ pot: 35, toCall: 0 });
    expect(openingMoney(10, 25, "BTN/SB")).toEqual({ pot: 35, toCall: 15 });
    expect(openingMoney(100, 200, "CO")).toEqual({ pot: 300, toCall: 200 });
  });

  it("sizes an unopened preflop raise at 3 big blinds", () => {
    const raised = decide({
      street: "preflop",
      hole: parseCards("As Ks"),
      board: [],
      potCents: 35,
      toCallCents: 0,
      position: "BTN",
      activePlayers: 6,
      bbCents: 25,
      seed: 4,
    });
    expect(raised.ready && raised.action).toBe("RAISE");
    if (raised.ready) expect(raised.amountCents).toBe(75);
  });
});
