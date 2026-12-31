import type { ChipSet } from "./chips";
import { mergeDuplicateRegulars } from "./roster";
import type { DB, Game, RosterFamily, RosterPlayer, SavedGame } from "../types";

export type BackupCategoryId = "roster" | "sets" | "history" | "settings" | "game";
export type ImportMode = "merge" | "replace";

export type BackupCategory = {
  id: BackupCategoryId;
  label: string;
  detail: string;
  count: number;
  available: boolean;
};

export type ParsedBackup = {
  roster: RosterPlayer[];
  families: RosterFamily[];
  sets: ChipSet[];
  activeSetId: string | null;
  history: SavedGame[];
  hostName: string | null;
  game: Game | null;
  present: Record<BackupCategoryId, boolean>;
};

export type ImportChoices = Record<BackupCategoryId, { on: boolean; mode: ImportMode }>;

export function describeBackup(raw: string): { ok: true; backup: ParsedBackup; categories: BackupCategory[] } | { ok: false; message: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, message: "That file isn't a Home Game backup" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, message: "That file isn't a Home Game backup" };
  }
  const obj = data as Record<string, unknown>;
  if (obj.version !== 1) return { ok: false, message: "That backup is from a different version" };

  const rosterPresent = Array.isArray(obj.roster);
  const familiesPresent = Array.isArray(obj.rosterFamilies);
  const setsPresent = Array.isArray(obj.sets);
  const historyPresent = Array.isArray(obj.history);
  const settingsPresent = typeof obj.hostName === "string";
  const gamePresent = isGame(obj.game);

  const roster = rosterPresent ? (obj.roster as unknown[]).filter(isRoster) : [];
  const families = familiesPresent ? (obj.rosterFamilies as unknown[]).filter(isFamily) : [];
  const sets = setsPresent ? (obj.sets as unknown[]).filter(isChipSet) : [];
  const history = historyPresent ? (obj.history as unknown[]).filter(isSavedGame) : [];
  const hostName = settingsPresent ? (obj.hostName as string).trim().slice(0, 24) : null;
  const game = gamePresent ? (obj.game as Game) : null;
  const activeSetId = typeof obj.activeSetId === "string" ? obj.activeSetId : null;

  const present: ParsedBackup["present"] = {
    roster: rosterPresent || familiesPresent,
    sets: setsPresent,
    history: historyPresent,
    settings: settingsPresent && !!hostName,
    game: gamePresent,
  };
  if (!Object.values(present).some(Boolean)) {
    return { ok: false, message: "That backup has nothing to import" };
  }

  const backup: ParsedBackup = { roster, families, sets, activeSetId, history, hostName, game, present };
  return { ok: true, backup, categories: categoriesOf(backup) };
}

export function categoriesOf(backup: ParsedBackup): BackupCategory[] {
  const familyBit = backup.families.length ? `, ${backup.families.length} famil${backup.families.length === 1 ? "y" : "ies"}` : "";
  return [
    {
      id: "roster",
      label: "Regulars",
      detail: backup.present.roster ? `${backup.roster.length} player${backup.roster.length === 1 ? "" : "s"}${familyBit}` : "Not in this backup",
      count: backup.roster.length + backup.families.length,
      available: backup.present.roster,
    },
    {
      id: "sets",
      label: "Chip sets",
      detail: backup.present.sets ? `${backup.sets.length} set${backup.sets.length === 1 ? "" : "s"}` : "Not in this backup",
      count: backup.sets.length,
      available: backup.present.sets && backup.sets.length > 0,
    },
    {
      id: "history",
      label: "Saved games",
      detail: backup.present.history ? `${backup.history.length} game${backup.history.length === 1 ? "" : "s"}` : "Not in this backup",
      count: backup.history.length,
      available: backup.present.history,
    },
    {
      id: "settings",
      label: "Settings",
      detail: backup.present.settings ? backup.hostName ?? "" : "Not in this backup",
      count: backup.present.settings ? 1 : 0,
      available: backup.present.settings,
    },
    {
      id: "game",
      label: "In-progress game",
      detail: backup.game ? `${backup.game.players?.length ?? 0} players at the table` : "Not in this backup",
      count: backup.game ? 1 : 0,
      available: backup.present.game,
    },
  ];
}

export function defaultChoices(categories: BackupCategory[]): ImportChoices {
  return {
    roster: choice(categories, "roster"),
    sets: choice(categories, "sets"),
    history: choice(categories, "history"),
    settings: choice(categories, "settings"),
    game: choice(categories, "game"),
  };
}

function choice(categories: BackupCategory[], id: BackupCategoryId): { on: boolean; mode: ImportMode } {
  const category = categories.find((item) => item.id === id);
  return { on: !!category?.available, mode: "merge" };
}

export function applyImport(current: DB, backup: ParsedBackup, choices: ImportChoices): { db: DB; summary: string } {
  let next: DB = {
    ...current,
    roster: current.roster.slice(),
    rosterFamilies: current.rosterFamilies.slice(),
    sets: current.sets.slice(),
    history: current.history.slice(),
    settings: { ...current.settings },
    game: current.game,
  };
  const notes: string[] = [];

  if (choices.roster.on && backup.present.roster) {
    if (choices.roster.mode === "replace") {
      next = { ...next, roster: backup.roster, rosterFamilies: backup.families };
      notes.push(`Regulars replaced (${backup.roster.length})`);
    } else {
      next = {
        ...next,
        roster: mergeById(current.roster, backup.roster),
        rosterFamilies: mergeById(current.rosterFamilies, backup.families),
      };
      notes.push(`Regulars merged (${backup.roster.length})`);
    }
  }

  if (choices.sets.on && backup.sets.length > 0) {
    const sets = choices.sets.mode === "replace" ? backup.sets : mergeById(current.sets, backup.sets);
    const activeSetId = sets.some((set) => set.id === next.activeSetId)
      ? next.activeSetId
      : sets.some((set) => set.id === backup.activeSetId)
        ? (backup.activeSetId as string)
        : sets[0].id;
    next = { ...next, sets, activeSetId };
    notes.push(`Chip sets ${choices.sets.mode === "replace" ? "replaced" : "merged"} (${backup.sets.length})`);
  }

  if (choices.history.on && backup.present.history) {
    next = {
      ...next,
      history: choices.history.mode === "replace" ? backup.history : mergeById(current.history, backup.history),
    };
    notes.push(`Saved games ${choices.history.mode === "replace" ? "replaced" : "merged"} (${backup.history.length})`);
  }

  if (choices.settings.on && backup.hostName) {
    if (choices.settings.mode === "replace" || !current.settings.hostName.trim()) {
      next = { ...next, settings: { ...current.settings, hostName: backup.hostName } };
      notes.push("Settings replaced");
    } else {
      notes.push("Settings kept");
    }
  }

  if (choices.game.on && backup.game) {
    const same = current.game.id === backup.game.id;
    if (choices.game.mode === "replace" || same) {
      next = { ...next, game: backup.game };
      notes.push("In-progress game replaced");
    } else {
      notes.push("In-progress game kept");
    }
  }

  next = { ...next, roster: mergeDuplicateRegulars(next.roster) };
  return { db: next, summary: notes.length ? notes.join(" · ") : "Nothing imported" };
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const merged = current.map((item) => {
    seen.add(item.id);
    return incomingById.get(item.id) ?? item;
  });
  for (const item of incoming) {
    if (!seen.has(item.id)) merged.push(item);
  }
  return merged;
}

function isRoster(value: unknown): value is RosterPlayer {
  if (!value || typeof value !== "object") return false;
  const player = value as RosterPlayer;
  return typeof player.id === "string" && typeof player.name === "string" && typeof player.color === "string" && typeof player.paidCash === "boolean";
}

function isFamily(value: unknown): value is RosterFamily {
  if (!value || typeof value !== "object") return false;
  const family = value as RosterFamily;
  return typeof family.id === "string" && typeof family.name === "string" && Array.isArray(family.memberNames);
}

function isChipSet(value: unknown): value is ChipSet {
  if (!value || typeof value !== "object") return false;
  const set = value as ChipSet;
  return typeof set.id === "string" && typeof set.name === "string" && (set.unit === "cents" || set.unit === "dollars") && Array.isArray(set.chips);
}

function isSavedGame(value: unknown): value is SavedGame {
  if (!value || typeof value !== "object") return false;
  const game = value as SavedGame;
  return typeof game.id === "string" && typeof game.savedAt === "string" && Array.isArray(game.players);
}

function isGame(value: unknown): value is Game {
  if (!value || typeof value !== "object") return false;
  const game = value as Game;
  return typeof game.id === "string" && typeof game.step === "string" && Array.isArray(game.players) && typeof game.buyInCents === "number";
}
