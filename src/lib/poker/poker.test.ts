import { describe, expect, it } from "vitest";
import { cardKey, formatHand, parseCards, parseHand } from "./cards";
import { decide, explanationAgrees, neededEquity, potAfterCall, winEquity } from "./decide";
import { rangeTier } from "./ranges";
import { hitChance, readDraw } from "./draws";
import { evaluate, handName } from "./eval";
import { nextButton, positionOrder, seatPositions } from "./seats";

const cards = (text: string) => parseCards(text);

describe("shorthand", () => {
  it("reads the hands Hugo actually types", () => {
    const off = parseHand("k9o");
    expect(off.ok).toBe(true);
    expect(off.hole.map((card) => card.rank)).toEqual(["K", "9"]);
    expect(off.hole[0].suit).not.toBe(off.hole[1].suit);
    expect(off.board).toEqual([]);

    const suited = parseHand("AKs");
    expect(suited.hole.map(cardKey)).toEqual(["As", "Ks"]);

    const tens = parseHand("109s");
    expect(tens.hole.map(cardKey)).toEqual(["Ts", "9s"]);

    const queens = parseHand("QQ");
    expect(queens.hole.map((card) => card.rank)).toEqual(["Q", "Q"]);
    expect(new Set(queens.hole.map((card) => card.suit)).size).toBe(2);

    expect(parseHand("As 9s").hole.map(cardKey)).toEqual(["As", "9s"]);
    expect(parseHand("Qs 7s 2c").board.map(cardKey)).toEqual(["Qs", "7s", "2c"]);
    const both = parseHand("As 9s | Qs 7s 2c");
    expect(both.hole.map(cardKey)).toEqual(["As", "9s"]);
    expect(both.board.map(cardKey)).toEqual(["Qs", "7s", "2c"]);
    expect(parseHand("As 9s Qs 7s 2c").hole.map(cardKey)).toEqual(["As", "9s"]);
    const reversed = parseHand("9ko");
    expect(reversed.ok).toBe(true);
    expect(reversed.hole.map((card) => card.rank).sort()).toEqual(["9", "K"]);
    expect(reversed.hole[0].suit).not.toBe(reversed.hole[1].suit);
    expect(parseHand("As Kh | Qs 7s 2c").board.map(cardKey)).toEqual(["Qs", "7s", "2c"]);
    expect(parseHand("As As").ok).toBe(false);
    const river = parseHand("7d Qs | 5d Qd Kc 3s Qh");
    expect(river.ok).toBe(true);
    if (river.ok) expect(formatHand(river.hole, river.board)).toBe("7d Qs | 5d Qd Kc 3s Qh");
  });

  it("rejects a card that is already on the table", () => {
    expect(parseHand("As As").ok).toBe(false);
    expect(parseHand("As 9s | As 7s 2c").ok).toBe(false);
  });

  it("gives a preflop combo suits that do not collide with the board", () => {
    const parsed = parseHand("AKs | As Kd Qc");
    expect(parsed.ok).toBe(false);
    const live = parseHand("AKs | 2h 7d 9c");
    expect(live.ok).toBe(true);
    expect(live.hole[0].suit).toBe(live.hole[1].suit);
    expect(live.hole.map(cardKey)).not.toEqual(expect.arrayContaining(live.board.map(cardKey)));
  });
});

describe("seats", () => {
  it("names every seat clockwise from the button for 2 to 9 players", () => {
    expect(positionOrder(2)).toEqual(["BTN/SB", "BB"]);
    expect(positionOrder(3)).toEqual(["BTN", "SB", "BB"]);
    expect(positionOrder(4)).toEqual(["BTN", "SB", "BB", "CO"]);
    expect(positionOrder(5)).toEqual(["BTN", "SB", "BB", "HJ", "CO"]);
    expect(positionOrder(6)).toEqual(["BTN", "SB", "BB", "LJ", "HJ", "CO"]);
    expect(positionOrder(7)).toEqual(["BTN", "SB", "BB", "UTG", "LJ", "HJ", "CO"]);
    expect(positionOrder(8)).toEqual(["BTN", "SB", "BB", "UTG", "UTG+1", "LJ", "HJ", "CO"]);
    expect(positionOrder(9)).toEqual(["BTN", "SB", "BB", "UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO"]);
    for (let n = 2; n <= 9; n += 1) {
      expect(new Set(positionOrder(n)).size).toBe(n);
    }
  });

  it("puts the button's seat on BTN and walks clockwise", () => {
    expect(seatPositions(6, 1)).toEqual(["CO", "BTN", "SB", "BB", "LJ", "HJ"]);
    expect(seatPositions(9, 0)[0]).toBe("BTN");
    expect(seatPositions(9, 0)[8]).toBe("CO");
    expect(seatPositions(2, 1)).toEqual(["BB", "BTN/SB"]);
    expect(nextButton(1, 6)).toBe(2);
    expect(nextButton(5, 6)).toBe(0);
  });
});

describe("evaluator", () => {
  it("ranks the made hands, including a wheel and the best five of seven", () => {
    expect(handName(evaluate(cards("Ah Kh Qh Jh Th"))!)).toBe("Royal flush");
    expect(evaluate(cards("9h 8h 7h 6h 5h"))!.name).toBe("Straight flush");
    expect(evaluate(cards("Ah Ad Ac As Kh"))!.name).toBe("Four of a kind");
    expect(evaluate(cards("Ah Ad Ac Kh Kd"))!.name).toBe("Full house");
    expect(evaluate(cards("Ah Kh Qh Jh 9h"))!.name).toBe("Flush");
    expect(evaluate(cards("Ah Kd Qc Js Th"))!.name).toBe("Straight");
    expect(evaluate(cards("Ah 2d 3c 4s 5h"))!.name).toBe("Straight");
    expect(evaluate(cards("Ah Ad Ac Kh Qd"))!.name).toBe("Three of a kind");
    expect(evaluate(cards("Ah Ad Kh Kd Qc"))!.name).toBe("Two pair");
    expect(evaluate(cards("Ah Ad Kh Qc Js"))!.name).toBe("Pair");
    expect(evaluate(cards("Ah Ad Kh Qc Js"))!.score).toBeGreaterThan(evaluate(cards("Ah Ad Kh Qc 9s"))!.score);
    expect(evaluate(cards("Ah Kd Qc Js 9h"))!.name).toBe("High card");
    const wheel = evaluate(cards("Ah 2d 3c 4s 5h"))!;
    const six = evaluate(cards("2h 3d 4c 5s 6h"))!;
    expect(six.score).toBeGreaterThan(wheel.score);
    const seven = evaluate(cards("Ah Kh Qh Jh Th 2c 3d"))!;
    expect(handName(seven)).toBe("Royal flush");
  });
});

describe("draws and pot odds", () => {
  it("counts a nut flush draw, an open-ender, and a gutshot", () => {
    const nut = readDraw(cards("As 9s"), cards("Qs 7s 2c"));
    expect(nut.label).toBe("Nut flush draw");
    expect(nut.outs).toBe(9);
    expect(nut.hit).toBeCloseTo(hitChance(9, 2), 5);
    expect(Math.round(nut.hit * 100)).toBe(35);

    const open = readDraw(cards("Ts 9d"), cards("8c 7h 2d"));
    expect(open.label).toBe("Open-ended straight draw");
    expect(open.outs).toBe(8);

    const gut = readDraw(cards("Jh 9d"), cards("8c 7s 2d"));
    expect(gut.label).toBe("Gutshot");
    expect(gut.outs).toBe(4);
  });

  it("turns $10 into a $20 pot into the 25% the explanation quotes", () => {
    expect(neededEquity(2000, 1000)).toBe(0.25);
    expect(potAfterCall(2000, 1000)).toBe(4000);
    expect(neededEquity(2000, 0)).toBe(0);
  });
});

describe("decisions", () => {
  it("raises aces on the button and folds seven-deuce to a raise under the gun", () => {
    const raised = decide({
      street: "preflop",
      hole: cards("As Ah"),
      board: [],
      potCents: 150,
      toCallCents: 0,
      position: "BTN",
      activePlayers: 6,
      bbCents: 10,
      seed: 1,
    });
    expect(raised.ready && raised.action).toBe("RAISE");

    const folded = decide({
      street: "preflop",
      hole: cards("7c 2d"),
      board: [],
      potCents: 2000,
      toCallCents: 1000,
      position: "UTG",
      activePlayers: 9,
      bbCents: 100,
      seed: 2,
    });
    expect(folded.ready && folded.action).toBe("FOLD");
    if (folded.ready) expect(folded.detail).toContain("25%");
  });

  it("calls a nut flush draw when the price is 25% and the draw hits 35%", () => {
    const call = decide({
      street: "flop",
      hole: cards("As 9s"),
      board: cards("Qs 7s 2c"),
      potCents: 20,
      toCallCents: 10,
      position: "CO",
      activePlayers: 2,
      seed: 3,
    });
    expect(call.ready).toBe(true);
    if (!call.ready) return;
    expect(call.action).toBe("CALL");
    expect(call.outs).toBe(9);
    expect(Math.round(call.hit * 100)).toBe(35);
    expect(Math.round(call.needed * 100)).toBe(25);
    expect(call.detail).toContain("you need 25%.");
    expect(call.detail).toContain("about 35% of the time");
    expect(call.detail).not.toContain("%%");
    expect(call.detail).toContain("10 into a 30 pot makes it 40");
    expect(call.detail).not.toContain("$");
    expect(call.title).toBe("CALL 10");
  });

  it("raises 65o heads-up on the button when the price is 20%", () => {
    expect(rangeTier(cards("6c 5d"), "BTN/SB", 2)).toBe("raise");
    const spot = decide({
      street: "preflop",
      hole: cards("6c 5d"),
      board: [],
      potCents: 30,
      toCallCents: 10,
      position: "BTN/SB",
      activePlayers: 2,
      bbCents: 20,
      seed: 65,
    });
    expect(spot.ready).toBe(true);
    if (!spot.ready) return;
    expect(spot.action).toBe("CALL");
    expect(spot.title).toBe("CALL 10");
    expect(Math.round(spot.needed * 100)).toBe(20);
    expect(Math.round(spot.equity * 100)).toBeGreaterThanOrEqual(20);
    expect(spot.detail).not.toMatch(/not enough/i);
    expect(explanationAgrees(spot)).toBe(true);
  });

  it("keeps the win bar on equity when the draw itself is short of the price", () => {
    const spot = decide({
      street: "turn",
      hole: cards("6c 5d"),
      board: cards("8h 7s 2c Kd"),
      potCents: 100,
      toCallCents: 50,
      position: "BTN/SB",
      activePlayers: 2,
      bbCents: 20,
    });
    expect(spot.ready).toBe(true);
    if (!spot.ready) return;
    expect(spot.barLabel).toBe("Your win");
    expect(spot.barValue).toBe(spot.equity);
    expect(Math.round(spot.hit * 100)).toBe(17);
    expect(Math.round(spot.needed * 100)).toBe(25);
    expect(spot.detail).toContain("about 17% of the time");
    expect(spot.detail).not.toMatch(/17% of the time, ahead|17%.*clears the 25%/);
    if (Math.round(spot.equity * 100) >= 25) {
      expect(spot.action).toBe("CALL");
      expect(spot.detail).toContain(`ahead of the ${Math.round(spot.needed * 100)}%`);
    }
    expect(explanationAgrees(spot)).toBe(true);
  });

  it("calls a river ace-high hand a high card", () => {
    const spot = decide({
      street: "river",
      hole: cards("6c 5d"),
      board: cards("8h 7s 2c Kd Ah"),
      potCents: 200,
      toCallCents: 0,
      position: "BB",
      activePlayers: 2,
      bbCents: 20,
    });
    expect(spot.ready).toBe(true);
    if (!spot.ready) return;
    expect(spot.detail.toLowerCase()).toContain("high card");
    expect(spot.detail.toLowerCase()).not.toContain("no made hand");
    expect(spot.made).toBe("high card");
    expect(explanationAgrees(spot)).toBe(true);
  });

  it("never calls a clearing win rate not enough", () => {
    const spots = [
      decide({ street: "preflop", hole: cards("7c 2d"), board: [], potCents: 20, toCallCents: 80, position: "UTG", activePlayers: 9, bbCents: 20, seed: 7 }),
      decide({ street: "preflop", hole: cards("As Ks"), board: [], potCents: 30, toCallCents: 0, position: "BTN", activePlayers: 6, bbCents: 20, seed: 8 }),
      decide({ street: "flop", hole: cards("As 9s"), board: cards("Qs 7s 2c"), potCents: 40, toCallCents: 20, position: "CO", activePlayers: 4, bbCents: 20, seed: 9 }),
      decide({ street: "flop", hole: cards("Ah Ad"), board: cards("Ac 7d 2h"), potCents: 40, toCallCents: 0, position: "BTN", activePlayers: 6, bbCents: 20, seed: 10 }),
      decide({ street: "turn", hole: cards("As 9s"), board: cards("Qs 7s 2c Kd"), potCents: 80, toCallCents: 40, position: "CO", activePlayers: 2, bbCents: 20, seed: 11 }),
    ];
    for (const spot of spots) {
      expect(explanationAgrees(spot)).toBe(true);
      if (!spot.ready) continue;
      const shown = Math.round(Math.max(spot.barValue, spot.equity, spot.hit) * 100);
      const need = Math.round(spot.needed * 100);
      if (shown >= need) expect(spot.detail).not.toMatch(/not enough|short of|under the/i);
    }
    const trash = spots[0];
    expect(trash.ready && trash.action).toBe("FOLD");
  });

  it("gives the nuts 100% on the river against one player", () => {
    const equity = winEquity(cards("Ah 4h"), cards("2h 7h 9h Kc 3d"), 1, 1);
    expect(equity).toBe(1);
  });
});
