import { describe, expect, it } from "vitest";
import { removeFamily, upsertFamily } from "./families";
import familiesSheet from "../screens/Families.tsx?raw";
import { settlementShareLines, type Settlement } from "./settle";
import { shareBoardHeight } from "./share-board";

describe("saved families", () => {
  it("renames a family and moves a player off the other family", () => {
    const start = [
      { id: "smith", name: "Smith family", memberNames: ["Mom", "Dad"] },
      { id: "lee", name: "Lee family", memberNames: ["Ann", "Bo"] },
    ];
    const next = upsertFamily(start, { id: "smith", name: "The Smiths", memberNames: ["Mom", "Dad", "Ann"] });
    expect(next.find((family) => family.id === "smith")).toEqual({
      id: "smith",
      name: "The Smiths",
      memberNames: ["Mom", "Dad", "Ann"],
    });
    expect(next.find((family) => family.id === "lee")).toBeUndefined();
  });

  it("closes the family editor after Save", () => {
    const commit = familiesSheet.slice(familiesSheet.indexOf("function commit"), familiesSheet.indexOf("if (!open)"));
    expect(commit).toContain("onChange(");
    expect(commit).toContain("onClose()");
  });

  it("deletes a family and refuses one with a single player", () => {
    const start = [{ id: "smith", name: "Smith family", memberNames: ["Mom", "Dad"] }];
    expect(removeFamily(start, "smith")).toEqual([]);
    expect(upsertFamily(start, { id: "smith", name: "Smith family", memberNames: ["Mom"] })).toEqual([]);
  });
});

describe("shared results", () => {
  it("grows the picture when settlement lines are included", () => {
    expect(shareBoardHeight(4, 3)).toBeGreaterThan(shareBoardHeight(4, 0));
  });

  it("lists who pays whom for the picture", () => {
    const result = {
      payments: [{ id: "p", fromId: "h", fromName: "Hugo", toId: "m", toName: "Mom", amountCents: 500, kind: "table" }],
      groups: [],
    } as unknown as Settlement;
    expect(settlementShareLines(result)).toEqual([{ text: "Hugo pays Mom", amount: "$5.00" }]);
  });
});
