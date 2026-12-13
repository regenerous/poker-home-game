import { describe, expect, it } from "vitest";
import { applyImport, defaultChoices, describeBackup } from "./backup";
import type { DB } from "../types";

const phone: DB = {
  version: 1,
  settings: { hostName: "Hugo" },
  roster: [{ id: "r1", name: "Hugo", color: "#3b82f6", paidCash: false }],
  rosterFamilies: [],
  sets: [{ id: "home", name: "Home", unit: "dollars", chips: [] }],
  activeSetId: "home",
  game: { id: "live", step: "live", buyInCents: 2000, sbCents: 10, bbCents: 25, players: [], stack: null, stackKey: null, chips: null, rebuys: [], paid: {}, countingId: null },
  history: [{ id: "h1", savedAt: "2026-12-01T00:00:00.000Z", buyInCents: 2000, sbCents: 10, bbCents: 25, players: [] }],
};

const file = {
  version: 1,
  hostName: "Pat",
  roster: [
    { id: "r1", name: "Hugo B", color: "#3b82f6", paidCash: true },
    { id: "r2", name: "Mom", color: "#e0539a", paidCash: false },
  ],
  rosterFamilies: [{ id: "f1", name: "Smith family", memberNames: ["Mom", "Dad"] }],
  sets: [{ id: "cabin", name: "Cabin", unit: "cents", chips: [] }],
  activeSetId: "cabin",
  history: [
    { id: "h1", savedAt: "2026-12-02T00:00:00.000Z", buyInCents: 2500, sbCents: 10, bbCents: 25, players: [] },
    { id: "h2", savedAt: "2026-12-03T00:00:00.000Z", buyInCents: 2000, sbCents: 10, bbCents: 25, players: [] },
  ],
  game: { id: "other", step: "count", buyInCents: 2000, sbCents: 10, bbCents: 25, players: [{ id: "p", name: "Mom" }] },
};

describe("describeBackup", () => {
  it("rejects a file that is not a backup and leaves the decision to the caller", () => {
    expect(describeBackup("nope").ok).toBe(false);
    expect(describeBackup("{\"version\":2}").ok).toBe(false);
    expect(describeBackup("{\"version\":1}").ok).toBe(false);
  });

  it("lists what the file contains and marks the rest unavailable", () => {
    const parsed = describeBackup(JSON.stringify({ version: 1, roster: file.roster, rosterFamilies: file.rosterFamilies }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const byId = Object.fromEntries(parsed.categories.map((category) => [category.id, category]));
    expect(byId.roster.available).toBe(true);
    expect(byId.roster.detail).toBe("2 players, 1 family");
    expect(byId.sets.available).toBe(false);
    expect(byId.history.available).toBe(false);
    expect(byId.settings.available).toBe(false);
    expect(byId.game.available).toBe(false);
    expect(defaultChoices(parsed.categories).roster.on).toBe(true);
    expect(defaultChoices(parsed.categories).sets.on).toBe(false);
  });
});

describe("applyImport", () => {
  const parsed = describeBackup(JSON.stringify(file));
  if (!parsed.ok) throw new Error("fixture");
  const choices = defaultChoices(parsed.categories);

  it("merges by id and leaves an unchecked category alone", () => {
    const { db, summary } = applyImport(phone, parsed.backup, {
      ...choices,
      history: { on: false, mode: "merge" },
      game: { on: true, mode: "merge" },
      settings: { on: true, mode: "merge" },
    });
    expect(db.roster.map((player) => player.id)).toEqual(["r1", "r2"]);
    expect(db.roster[0].name).toBe("Hugo B");
    expect(db.rosterFamilies).toHaveLength(1);
    expect(db.sets.map((set) => set.id)).toEqual(["home", "cabin"]);
    expect(db.activeSetId).toBe("home");
    expect(db.history.map((game) => game.id)).toEqual(["h1"]);
    expect(db.settings.hostName).toBe("Hugo");
    expect(db.game.id).toBe("live");
    expect(summary).toContain("Regulars merged");
    expect(summary).toContain("Settings kept");
    expect(summary).toContain("In-progress game kept");
  });

  it("replaces only the checked categories", () => {
    const { db } = applyImport(phone, parsed.backup, {
      roster: { on: true, mode: "replace" },
      sets: { on: true, mode: "replace" },
      history: { on: true, mode: "replace" },
      settings: { on: true, mode: "replace" },
      game: { on: true, mode: "replace" },
    });
    expect(db.roster.map((player) => player.name)).toEqual(["Hugo B", "Mom"]);
    expect(db.sets.map((set) => set.id)).toEqual(["cabin"]);
    expect(db.activeSetId).toBe("cabin");
    expect(db.history.map((game) => game.id)).toEqual(["h1", "h2"]);
    expect(db.history[0].buyInCents).toBe(2500);
    expect(db.settings.hostName).toBe("Pat");
    expect(db.game.id).toBe("other");
  });
});
