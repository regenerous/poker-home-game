import { describe, expect, it } from "vitest";
import { playerInCents, planRebuy } from "./game";
import { defaultChipSet, valueCents } from "./chips";
import type { SnapChip } from "../types";

describe("rebuys", () => {
  it("adds a custom rebuy on top of the opening buy-in", () => {
    const player = { id: "hugo", buyIns: 1 };
    const rebuys = [{ playerId: "hugo", cents: 1500, chips: {} }];
    expect(playerInCents(player, 2000, rebuys)).toBe(3500);
  });

  it("plans the opening stack when the rebuy matches the buy-in", () => {
    const chips: SnapChip[] = defaultChipSet().chips.map((c) => ({
      ...c,
      valueCents: valueCents(c.label, "cents"),
    }));
    const stack = { white: 15, red: 17, green: 8, blue: 8, black: 8, pink: 1, yellow: 0 };
    const plan = planRebuy(2000, { buyInCents: 2000, stack, players: [{ id: "a" } as never, { id: "b" } as never], rebuys: [] }, chips);
    expect(plan.impossible).toBe(false);
    expect(plan.lines.find((l) => l.chip.id === "pink")?.give).toBe(1);
    expect(plan.lines.reduce((s, l) => s + l.give * l.chip.valueCents, 0)).toBe(2000);
  });
});
