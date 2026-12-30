import { describe, expect, it } from "vitest";
import { tapSoundsOn } from "./tap-sound";

describe("tap sounds", () => {
  it("defaults to on and stays off only when turned off", () => {
    expect(tapSoundsOn(undefined)).toBe(true);
    expect(tapSoundsOn(true)).toBe(true);
    expect(tapSoundsOn(false)).toBe(false);
  });
});
