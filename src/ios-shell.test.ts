import { describe, expect, it } from "vitest";
import { standaloneBottomGap } from "./ios-shell";

describe("standaloneBottomGap", () => {
  it("returns the status-bar shortfall when the bar stops at innerHeight", () => {
    expect(
      standaloneBottomGap({
        screenHeight: 874,
        innerHeight: 812,
        safeTopPx: 62,
        barBottom: 812,
      }),
    ).toBe(62);
  });

  it("returns 0 once the viewport reaches the glass", () => {
    expect(
      standaloneBottomGap({
        screenHeight: 874,
        innerHeight: 874,
        safeTopPx: 62,
        barBottom: 874,
      }),
    ).toBe(0);
  });

  it("returns 0 when the shortfall is not the top inset", () => {
    expect(
      standaloneBottomGap({
        screenHeight: 874,
        innerHeight: 800,
        safeTopPx: 62,
        barBottom: 800,
      }),
    ).toBe(0);
  });

  it("returns 0 in a browser tab where the screen and viewport match", () => {
    expect(
      standaloneBottomGap({
        screenHeight: 852,
        innerHeight: 852,
        safeTopPx: 0,
        barBottom: 852,
      }),
    ).toBe(0);
  });
});
