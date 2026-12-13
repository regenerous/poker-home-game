import { describe, expect, it } from "vitest";
import { capitalizeName } from "./names";

describe("capitalizeName", () => {
  it("capitalizes only the first character", () => {
    expect(capitalizeName("ada")).toBe("Ada");
    expect(capitalizeName("mary ann")).toBe("Mary ann");
    expect(capitalizeName("  émile  ")).toBe("Émile");
  });

  it("keeps an already capitalized name", () => {
    expect(capitalizeName("Hugo")).toBe("Hugo");
  });

  it("returns empty for a blank name", () => {
    expect(capitalizeName("   ")).toBe("");
  });
});
