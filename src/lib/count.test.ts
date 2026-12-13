import { describe, expect, it } from "vitest";
import { parseChipCount } from "./count";

describe("parseChipCount", () => {
  it("accepts a typed count and clamps the floor at 0", () => {
    expect(parseChipCount("12", 3)).toBe(12);
    expect(parseChipCount("0", 4)).toBe(0);
    expect(parseChipCount("08", 1)).toBe(8);
  });

  it("keeps the previous count when the field is empty or not a number", () => {
    expect(parseChipCount("", 6)).toBe(6);
    expect(parseChipCount("  ", 6)).toBe(6);
    expect(parseChipCount("1.5", 6)).toBe(6);
    expect(parseChipCount("nope", 6)).toBe(6);
  });

  it("caps a huge count at the stepper maximum", () => {
    expect(parseChipCount("9999", 2, 500)).toBe(500);
  });
});
