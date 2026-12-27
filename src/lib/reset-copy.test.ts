import { describe, expect, it } from "vitest";
import { RESET_COPY } from "./reset-copy";
import pots from "../screens/Pots.tsx?raw";
import decisions from "../screens/Decisions.tsx?raw";
import stacks from "../screens/Stacks.tsx?raw";
import handoff from "../screens/Handoff.tsx?raw";
import setup from "../screens/Setup.tsx?raw";
import chips from "../screens/Chips.tsx?raw";
import ui from "../ui.tsx?raw";

const screens = { pots, decisions, stack: stacks, handoff, setup, chipSet: chips, chip: chips };

describe("reset confirmation", () => {
  it("says what each reset clears", () => {
    for (const copy of Object.values(RESET_COPY)) {
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.body.length).toBeGreaterThan(20);
      expect(copy.confirmLabel.length).toBeGreaterThan(0);
    }
  });

  it("asks before every reset action", () => {
    for (const [key, source] of Object.entries(screens)) {
      expect(source, key).toContain("ConfirmReset");
      expect(source, key).toContain(`RESET_COPY.${key}`);
    }
    expect(ui).toContain("reset-cancel");
    expect(ui.indexOf("reset-cancel")).toBeLessThan(ui.indexOf("reset-confirm"));
  });
});
