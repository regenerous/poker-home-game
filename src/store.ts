import { useSyncExternalStore } from "react";
import { defaultChipSet, PLAYER_COLORS, type Chip, type ChipSet } from "./lib/chips";
import { applyImport, describeBackup, type ImportChoices, type ParsedBackup } from "./lib/backup";
import { activeChips, chipsRemaining, dollarsForTotalMode, handoffFits, handoffValue, isCashedOut, savedPlayers, stackInputKey } from "./lib/game";
import { removeFamily, upsertFamily } from "./lib/families";
import { forgetRegular, mergeDuplicateRegulars } from "./lib/roster";
import { applySavedGameEdit, replaceSavedGame } from "./lib/history-edit";
import { setSavedGameMoney } from "./lib/standings";
import { capitalizeName } from "./lib/names";
import { buildStack, maxPerPlayer } from "./lib/stacks";
import { valueCents } from "./lib/chips";
import type { DB, Game, GameFamily, GamePlayer, RosterFamily, RosterPlayer, SavedGame, Settings, SnapChip, Step, Tab } from "./types";

const KEY = "homegame.v1";

export type StandingsTab = "tonight" | "all";
export type StandingsKind = "real" | "play";

type Extra = {
  flash: string | null;
  settingsOpen: boolean;
  tab: Tab;
  standingsTab: StandingsTab;
  standingsKind: StandingsKind;
  /** History game open as a full-screen detail. */
  historyId: string | null;
};

export type Snapshot = DB & Extra;

let state: DB = load();
let extra: Extra = { flash: null, settingsOpen: false, tab: "game", standingsTab: "tonight", standingsKind: "real", historyId: null };
let snapshot: Snapshot = compose();
const listeners = new Set<() => void>();
let flashTimer = 0;

function compose(): Snapshot {
  return { ...state, ...extra };
}

function publish(persist: boolean) {
  snapshot = compose();
  if (persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode or a full disk — the night still runs in memory */
    }
  }
  for (const listener of listeners) listener();
}

function patch(next: DB) {
  state = next;
  publish(true);
}

function patchGame(game: Game) {
  patch({ ...state, game });
}

export function useApp(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

export function uid(): string {
  return crypto.randomUUID();
}

export function activeSet(db: Pick<DB, "sets" | "activeSetId">): ChipSet {
  return db.sets.find((s) => s.id === db.activeSetId) ?? db.sets[0];
}

export function showFlash(message: string) {
  window.clearTimeout(flashTimer);
  extra = { ...extra, flash: message };
  publish(false);
  flashTimer = window.setTimeout(() => {
    extra = { ...extra, flash: null };
    publish(false);
  }, 3400);
}

export function setTab(tab: Tab) {
  extra = { ...extra, tab, historyId: tab === "standings" ? extra.historyId : null };
  publish(false);
}

export function setStandingsTab(standingsTab: StandingsTab) {
  extra = { ...extra, standingsTab };
  publish(false);
}

export function setStandingsKind(standingsKind: StandingsKind) {
  extra = { ...extra, standingsKind };
  publish(false);
}

export function setRealMoney(realMoney: boolean) {
  patchGame({ ...state.game, realMoney });
}

export function setHistoryRealMoney(id: string, realMoney: boolean) {
  patch({ ...state, history: setSavedGameMoney(state.history, id, realMoney) });
}

export function openSettings() {
  extra = { ...extra, settingsOpen: true };
  publish(false);
}

export function closeSettings() {
  extra = { ...extra, settingsOpen: false };
  publish(false);
}

export function openHistory(id: string) {
  extra = { ...extra, historyId: id, tab: "standings" };
  publish(false);
}

export function closeHistory() {
  extra = { ...extra, historyId: null };
  publish(false);
}

export function setHostName(hostName: string) {
  patch({ ...state, settings: { ...state.settings, hostName: hostName.slice(0, 24) } });
}

export function setTapSounds(tapSounds: boolean) {
  patch({ ...state, settings: { ...state.settings, tapSounds } });
}

export function tapSoundsEnabled() {
  return state.settings.tapSounds !== false;
}

export function setBuyIn(cents: number) {
  patchGame({ ...state.game, buyInCents: clamp(cents, 100, 200_000) });
}

export function setBlind(which: "sb" | "bb", cents: number) {
  const value = clamp(cents, 0, 100_000);
  patchGame({
    ...state.game,
    sbCents: which === "sb" ? value : state.game.sbCents,
    bbCents: which === "bb" ? value : state.game.bbCents,
  });
}

export function addPlayer(name: string) {
  const trimmed = capitalizeName(name);
  if (!trimmed) return;
  if (trimmed.length > 24) {
    showFlash("Keep names to 24 characters");
    return;
  }
  if (state.game.players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
    showFlash(`${trimmed} is already at the table`);
    return;
  }
  if (state.game.players.length >= 12) {
    showFlash("12 players is the table limit");
    return;
  }
  const known = state.roster.find((r) => r.name.toLowerCase() === trimmed.toLowerCase());
  const player = blankPlayer(known?.name ?? trimmed, known?.color ?? nextColor(state.game.players.map((p) => p.color)), known?.paidCash ?? false);
  patch({
    ...state,
    roster: upsertRoster(state.roster, player),
    game: { ...state.game, players: [...state.game.players, player] },
  });
}

export function removePlayer(id: string) {
  patchGame({ ...state.game, players: state.game.players.filter((p) => p.id !== id) });
}

export function renamePlayer(id: string, name: string) {
  const trimmed = capitalizeName(name);
  if (!trimmed || trimmed.length > 24) return;
  const clash = state.game.players.some((p) => p.id !== id && p.name.toLowerCase() === trimmed.toLowerCase());
  if (clash) {
    showFlash(`${trimmed} is already at the table`);
    return;
  }
  const players = state.game.players.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
  const player = players.find((p) => p.id === id);
  patch({
    ...state,
    roster: player ? upsertRoster(state.roster, player) : state.roster,
    game: { ...state.game, players },
  });
}

export function togglePaid(id: string) {
  const players = state.game.players.map((p) => (p.id === id ? { ...p, paidCash: !p.paidCash } : p));
  const player = players.find((p) => p.id === id);
  patch({
    ...state,
    roster: player ? upsertRoster(state.roster, player) : state.roster,
    game: { ...state.game, players },
  });
}

export function cancelSetup() {
  patch({ ...state, game: newGame(state.settings.hostName) });
}

export function syncStack() {
  if (state.game.step !== "stacks" && state.game.step !== "setup") return;
  const set = activeSet(state);
  const key = stackInputKey(state.game, set);
  if (state.game.stack && state.game.stackKey === key) return;
  const plan = buildStack(state.game.buyInCents, state.game.players.length, stackChips(set));
  patchGame({
    ...state.game,
    stackKey: key,
    stack: plan.ok ? plan.counts : {},
  });
}

export function setStackCount(chipId: string, count: number) {
  syncStack();
  const set = activeSet(state);
  const chip = set.chips.find((c) => c.id === chipId);
  const stack = { ...(state.game.stack ?? {}) };
  const cap = maxPerPlayer(chip?.owned ?? 0, state.game.players.length);
  stack[chipId] = clamp(count, 0, cap);
  patchGame({ ...state.game, stack });
}

export function tweakStack(chipId: string, delta: number) {
  syncStack();
  setStackCount(chipId, (state.game.stack?.[chipId] ?? 0) + delta);
}

export function resetStack() {
  patchGame({ ...state.game, stack: null, stackKey: null });
  syncStack();
}

export function goToStep(step: Step) {
  const order: Step[] = ["setup", "stacks", "live", "count", "settle"];
  const from = order.indexOf(state.game.step);
  const to = order.indexOf(step);
  if (to < 0 || to >= from) return;
  // Chips are already on the table once the game is live.
  if (from >= 2 && to < 2) return;
  if (step === "stacks") syncStack();
  patchGame({ ...state.game, step });
}

export function dealChips() {
  if (state.game.players.length < 2) {
    showFlash("Add at least 2 players");
    return;
  }
  patchGame({ ...state.game, step: "stacks" });
  syncStack();
}

export function startGame(): boolean {
  const set = activeSet(state);
  const stack = state.game.stack ?? {};
  const chips = stackChips(set);
  const total = chips.reduce((s, c) => s + (stack[c.id] ?? 0) * c.valueCents, 0);
  const players = state.game.players.length;
  if (players < 2) {
    showFlash("Add at least 2 players");
    return false;
  }
  if (total !== state.game.buyInCents) {
    showFlash("The stack has to equal the buy-in");
    return false;
  }
  const short = chips.find((c) => (stack[c.id] ?? 0) * players > c.owned);
  if (short) {
    showFlash(`Not enough ${short.name} chips`);
    return false;
  }
  const snap: SnapChip[] = set.chips.map((c) => ({
    id: c.id,
    name: c.name,
    label: c.label,
    rim: c.rim,
    stripe: c.stripe,
    ink: c.ink,
    valueCents: valueCents(c.label, set.unit),
    owned: c.owned,
    included: c.included || (stack[c.id] ?? 0) > 0,
    weightCg: c.weightCg ?? null,
  }));
  patchGame({
    ...state.game,
    step: "live",
    stack,
    chips: snap,
    rebuys: [],
    paid: {},
    countingId: null,
    startedAt: new Date().toISOString(),
    endedAt: null,
    players: state.game.players.map((p) => ({
      ...p,
      buyIns: 1,
      countMode: snap.some((c) => (c.weightCg ?? 0) > 0) ? "weight" : "chips",
      chipCounts: {},
      chipWeights: {},
      totalCents: 0,
      confirmed: false,
    })),
  });
  return true;
}

export function rebuy(playerId: string, cents: number, chips: Record<string, number>) {
  if (state.game.step !== "live" && state.game.step !== "count") return;
  const player = state.game.players.find((p) => p.id === playerId);
  if (!player || isCashedOut(player)) {
    showFlash("They're cashed out. Undo that before a rebuy.");
    return;
  }
  const snap = state.game.chips ?? [];
  const given = positiveCounts(chips);
  const left = chipsRemaining(snap, state.game.players, state.game.stack, state.game.rebuys);
  if (!handoffFits(given, left) || handoffValue(given, snap) !== cents) {
    showFlash("Match the rebuy with chips from the box.");
    return;
  }
  patchGame({
    ...state.game,
    rebuys: [...state.game.rebuys, { playerId, cents, chips: given }],
  });
}

export function joinPlayer(name: string, paidCash: boolean, handoff?: { cents: number; chips: Record<string, number> }): boolean {
  if (state.game.step !== "live") return false;
  const trimmed = capitalizeName(name);
  if (!trimmed) return false;
  if (trimmed.length > 24) {
    showFlash("Keep names to 24 characters");
    return false;
  }
  if (state.game.players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
    showFlash(`${trimmed} is already at the table`);
    return false;
  }
  if (state.game.players.length >= 12) {
    showFlash("12 players is the table limit");
    return false;
  }
  const snap = state.game.chips ?? [];
  const cents = handoff?.cents ?? state.game.buyInCents;
  const given = positiveCounts(handoff?.chips ?? {});
  const left = chipsRemaining(snap, state.game.players, state.game.stack, state.game.rebuys);
  if (!handoff || !handoffFits(given, left) || handoffValue(given, snap) !== cents) {
    showFlash("Match the buy-in with chips from the box.");
    return false;
  }
  const known = state.roster.find((r) => r.name.toLowerCase() === trimmed.toLowerCase());
  const player = {
    ...blankPlayer(known?.name ?? trimmed, known?.color ?? nextColor(state.game.players.map((p) => p.color)), paidCash),
    buyIns: 1,
    joinedAt: new Date().toISOString(),
    openingChips: given,
    stakeCents: cents,
  };
  patch({
    ...state,
    roster: upsertRoster(state.roster, player),
    game: { ...state.game, players: [...state.game.players, player] },
  });
  return true;
}

export function cashOutPlayer(
  id: string,
  draft: Pick<GamePlayer, "countMode" | "chipCounts" | "chipWeights" | "totalCents">,
) {
  const player = state.game.players.find((p) => p.id === id);
  if (!player || isCashedOut(player)) return;
  const players = state.game.players.map((p) =>
    p.id === id
      ? {
          ...p,
          countMode: draft.countMode,
          chipCounts: draft.chipCounts,
          chipWeights: draft.chipWeights,
          totalCents: draft.totalCents,
          confirmed: true,
          cashedOutAt: new Date().toISOString(),
        }
      : p,
  );
  const next = players.find((p) => !p.confirmed && !isCashedOut(p));
  patchGame({ ...state.game, players, countingId: state.game.countingId === id ? (next?.id ?? null) : state.game.countingId });
}

export function undoCashOut(id: string) {
  patchGame({
    ...state.game,
    players: state.game.players.map((p) => (p.id === id ? { ...p, cashedOutAt: null, confirmed: false } : p)),
  });
  showFlash("Cash-out undone");
}

export function undoRebuy() {
  const last = state.game.rebuys[state.game.rebuys.length - 1];
  if (!last) return;
  const player = state.game.players.find((p) => p.id === last.playerId);
  if (player && isCashedOut(player)) {
    showFlash("Undo their cash-out before removing that rebuy.");
    return;
  }
  patchGame({ ...state.game, rebuys: state.game.rebuys.slice(0, -1) });
  showFlash("Rebuy removed");
}

export function endGame() {
  const first = state.game.players.find((p) => !isCashedOut(p));
  patchGame({
    ...state.game,
    step: "count",
    countingId: first?.id ?? null,
    endedAt: state.game.endedAt ?? new Date().toISOString(),
  });
}

export function setCounting(id: string) {
  patchGame({
    ...state.game,
    countingId: id,
    players: state.game.players.map((p) => (p.id === id ? { ...p, confirmed: false } : p)),
  });
}

export function setCountMode(id: string, mode: GamePlayer["countMode"]) {
  const chips = state.game.chips ?? [];
  patchGame({
    ...state.game,
    players: state.game.players.map((p) => {
      if (p.id !== id) return p;
      if (mode === "total" && p.countMode !== "total") {
        return { ...p, countMode: mode, totalCents: dollarsForTotalMode(p, chips), confirmed: false };
      }
      return { ...p, countMode: mode, confirmed: false };
    }),
  });
}

export function bumpChip(playerId: string, chipId: string, delta: number) {
  patchGame({
    ...state.game,
    players: state.game.players.map((p) => {
      if (p.id !== playerId) return p;
      const next = Math.max(0, Math.min(500, (p.chipCounts[chipId] ?? 0) + delta));
      return { ...p, countMode: "chips", confirmed: false, chipCounts: { ...p.chipCounts, [chipId]: next } };
    }),
  });
}

export function setChipCount(playerId: string, chipId: string, count: number) {
  const next = clamp(count, 0, 500);
  patchGame({
    ...state.game,
    players: state.game.players.map((p) =>
      p.id === playerId
        ? { ...p, countMode: "chips", confirmed: false, chipCounts: { ...p.chipCounts, [chipId]: next } }
        : p,
    ),
  });
}

export function revealColor(chipId: string) {
  const extra = state.game.extraColorIds ?? [];
  if (extra.includes(chipId)) return;
  if ((state.game.stack?.[chipId] ?? 0) > 0) return;
  patchGame({ ...state.game, extraColorIds: [...extra, chipId] });
}

export function hideColor(chipId: string) {
  const used = state.game.players.some((player) => (player.chipCounts[chipId] ?? 0) > 0 || (player.chipWeights?.[chipId] ?? 0) > 0);
  if (used) return;
  patchGame({ ...state.game, extraColorIds: (state.game.extraColorIds ?? []).filter((id) => id !== chipId) });
}

export function setChipWeight(playerId: string, chipId: string, cg: number) {
  patchGame({
    ...state.game,
    players: state.game.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            countMode: "weight",
            confirmed: false,
            chipWeights: { ...(p.chipWeights ?? {}), [chipId]: Math.max(0, Math.trunc(cg)) },
          }
        : p,
    ),
  });
}

export function setPlayerTotal(playerId: string, cents: number) {
  patchGame({
    ...state.game,
    players: state.game.players.map((p) =>
      p.id === playerId ? { ...p, countMode: "total", confirmed: false, totalCents: clamp(cents, 0, 5_000_000) } : p,
    ),
  });
}

export function confirmPlayer(id: string) {
  const players = state.game.players.map((p) => (p.id === id ? { ...p, confirmed: true } : p));
  const next = players.find((p) => !p.confirmed && !isCashedOut(p));
  patchGame({ ...state.game, players, countingId: next?.id ?? null });
}

export function openSettle() {
  patchGame({ ...state.game, step: "settle", families: state.game.families ?? suggestFamilies(state.rosterFamilies, state.game.players) });
}

/** First visit to settle fills families from the roster. Later visits keep the host's edits. */
export function ensureFamiliesSuggested() {
  if (state.game.families) return;
  patchGame({ ...state.game, families: suggestFamilies(state.rosterFamilies, state.game.players) });
}

export function deleteRegular(id: string) {
  const next = forgetRegular(state.roster, state.rosterFamilies, id);
  patch({ ...state, roster: next.roster, rosterFamilies: next.families });
}

export function saveRosterFamily(family: RosterFamily) {
  patch({ ...state, rosterFamilies: upsertFamily(state.rosterFamilies, family) });
}

export function deleteRosterFamily(id: string) {
  patch({ ...state, rosterFamilies: removeFamily(state.rosterFamilies, id) });
}

export function setFamilies(families: GameFamily[]) {
  patch({
    ...state,
    rosterFamilies: syncRosterFamilies(state.rosterFamilies, families, state.game.players),
    game: { ...state.game, families },
  });
}

/** Apply or clear the remembered grouping for this game, without forgetting it. */
export function useSavedFamilies(on: boolean) {
  patchGame({
    ...state.game,
    families: on ? suggestFamilies(state.rosterFamilies, state.game.players) : [],
  });
}

export function togglePaidPayment(id: string) {
  patchGame({ ...state.game, paid: { ...state.game.paid, [id]: !state.game.paid[id] } });
}

export function saveGame() {
  const players = savedPlayers(state.game, state.game.chips ?? []);
  const endedAt = state.game.endedAt ?? new Date().toISOString();
  const saved: SavedGame = {
    id: uid(),
    savedAt: new Date().toISOString(),
    buyInCents: state.game.buyInCents,
    sbCents: state.game.sbCents,
    bbCents: state.game.bbCents,
    startedAt: state.game.startedAt ?? null,
    endedAt,
    players,
    families: state.game.families ?? [],
    realMoney: state.game.realMoney !== false,
  };
  let roster = state.roster;
  for (const p of state.game.players) roster = upsertRoster(roster, p);
  state = { ...state, roster, history: [saved, ...state.history], game: newGame(state.settings.hostName) };
  extra = { ...extra, tab: "standings", standingsTab: "tonight", standingsKind: saved.realMoney === false ? "play" : "real", historyId: null };
  publish(true);
  showFlash("Saved to standings");
}

export function addManualGame(game: SavedGame) {
  extra = { ...extra, tab: "standings", standingsKind: game.realMoney === false ? "play" : "real", historyId: null };
  patch({ ...state, history: [game, ...state.history] });
  showFlash("Saved to standings");
}

export function updateManualGame(game: SavedGame) {
  const original = state.history.find((item) => item.id === game.id);
  if (!original?.manual) return;
  patch({ ...state, history: replaceSavedGame(state.history, { ...game, id: original.id, manual: true }) });
}

export function updateHistoryGame(draft: SavedGame) {
  const original = state.history.find((game) => game.id === draft.id);
  if (!original) return;
  patch({ ...state, history: replaceSavedGame(state.history, applySavedGameEdit(original, draft)) });
}

export function deleteHistory(id: string) {
  patch({ ...state, history: state.history.filter((g) => g.id !== id) });
  if (extra.historyId === id) closeHistory();
}

export function cancelGame() {
  patch({ ...state, game: newGame(state.settings.hostName) });
  showFlash("Game thrown away");
}

export function setUnit(unit: ChipSet["unit"]) {
  updateSet({ ...activeSet(state), unit });
}

export function updateChip(id: string, partial: Partial<Chip>) {
  const set = activeSet(state);
  updateSet({
    ...set,
    chips: set.chips.map((c) => (c.id === id ? { ...c, ...partial } : c)),
  });
}

export function addChip(): string {
  const set = activeSet(state);
  const id = uid();
  const chip: Chip = {
    id,
    name: "New",
    label: 1,
    rim: "#8b5cf6",
    stripe: "#ffffff",
    ink: "#4c1d95",
    owned: 25,
    included: true,
  };
  updateSet({ ...set, chips: [...set.chips, chip] });
  return id;
}

export function deleteChip(id: string) {
  const set = activeSet(state);
  if (set.chips.length <= 1) {
    showFlash("Keep at least one chip");
    return;
  }
  updateSet({ ...set, chips: set.chips.filter((c) => c.id !== id) });
}

export function selectSet(id: string) {
  if (!state.sets.some((s) => s.id === id)) return;
  patch({ ...state, activeSetId: id });
}

export function renameSet(name: string) {
  const trimmed = name.trim().slice(0, 24);
  if (!trimmed) return;
  updateSet({ ...activeSet(state), name: trimmed });
}

export function duplicateSet() {
  const cur = activeSet(state);
  const copy: ChipSet = {
    id: uid(),
    name: uniqueSetName(`${cur.name} copy`),
    unit: cur.unit,
    chips: cur.chips.map((c) => ({ ...c })),
  };
  patch({ ...state, sets: [...state.sets, copy], activeSetId: copy.id });
}

export function deleteSet(id: string) {
  if (state.sets.length <= 1) {
    showFlash("Keep at least one chip set");
    return;
  }
  const sets = state.sets.filter((s) => s.id !== id);
  patch({ ...state, sets, activeSetId: state.activeSetId === id ? sets[0].id : state.activeSetId });
}

export function exportBackup(): string {
  const payload = {
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    hostName: state.settings.hostName,
    roster: state.roster,
    rosterFamilies: state.rosterFamilies,
    sets: state.sets,
    activeSetId: state.activeSetId,
    history: state.history,
    game: state.game,
  };
  return JSON.stringify(payload, null, 2);
}

export function readBackup(raw: string) {
  return describeBackup(raw);
}

export function commitImport(backup: ParsedBackup, choices: ImportChoices): boolean {
  const { db, summary } = applyImport(state, backup, choices);
  patch(db);
  showFlash(summary);
  return true;
}

export function eraseAll() {
  state = fresh(state.settings.hostName);
  state = { ...state, settings: { hostName: state.settings.hostName, tapSounds: true } };
  extra = { flash: null, settingsOpen: true, tab: "game", standingsTab: "tonight", standingsKind: "real", historyId: null };
  publish(true);
  showFlash("Everything on this phone was erased");
}

export function chipsFor(db: Snapshot): SnapChip[] {
  return activeChips(db.game, activeSet(db));
}

function updateSet(set: ChipSet) {
  patch({ ...state, sets: state.sets.map((s) => (s.id === set.id ? set : s)) });
}

function stackChips(set: ChipSet) {
  return set.chips.map((c) => ({
    id: c.id,
    name: c.name,
    label: c.label,
    valueCents: valueCents(c.label, set.unit),
    owned: c.owned,
    included: c.included,
  }));
}

function blankPlayer(name: string, color: string, paidCash: boolean): GamePlayer {
  return {
    id: uid(),
    name,
    color,
    paidCash,
    buyIns: 0,
    countMode: "chips",
    chipCounts: {},
    chipWeights: {},
    totalCents: 0,
    confirmed: false,
  };
}

function nextColor(used: string[]): string {
  return PLAYER_COLORS.find((c) => !used.includes(c)) ?? PLAYER_COLORS[used.length % PLAYER_COLORS.length];
}

function upsertRoster(roster: RosterPlayer[], player: Pick<GamePlayer, "name" | "color" | "paidCash">): RosterPlayer[] {
  const key = player.name.trim().toLowerCase();
  const i = roster.findIndex((r) => r.name.trim().toLowerCase() === key);
  if (i >= 0) {
    const next = roster.slice();
    next[i] = { ...next[i], name: player.name.trim(), color: player.color, paidCash: player.paidCash };
    return next;
  }
  return [...roster, { id: uid(), name: player.name.trim(), color: player.color, paidCash: player.paidCash }];
}

function uniqueSetName(base: string): string {
  const names = new Set(state.sets.map((s) => s.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let n = 2; n < 50; n++) {
    const candidate = `${base} ${n}`;
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${uid().slice(0, 4)}`;
}

function positiveCounts(counts: Record<string, number>): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [id, n] of Object.entries(counts)) {
    const count = Math.trunc(n);
    if (count > 0) next[id] = count;
  }
  return next;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function newGame(hostName: string): Game {
  const name = hostName.trim() || "Hugo";
  return {
    id: uid(),
    step: "setup",
    buyInCents: 2000,
    sbCents: 10,
    bbCents: 25,
    players: [blankPlayer(name, PLAYER_COLORS[0], false)],
    stack: null,
    stackKey: null,
    chips: null,
    rebuys: [],
    paid: {},
    countingId: null,
    realMoney: true,
  };
}

function fresh(hostName = "Hugo"): DB {
  const set = defaultChipSet();
  const game = newGame(hostName);
  return {
    version: 1,
    settings: { hostName, tapSounds: true },
    roster: game.players.map((p) => ({ id: uid(), name: p.name, color: p.color, paidCash: p.paidCash })),
    rosterFamilies: [],
    sets: [set],
    activeSetId: set.id,
    game,
    history: [],
  };
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const data = JSON.parse(raw) as Partial<DB>;
    if (data.version !== 1 || !Array.isArray(data.sets) || !data.game || !data.settings) return fresh();
    const stored = data.settings as Settings & { apiKey?: string; photoProxyUrl?: string; visionModel?: string };
    const dropKey = stored.apiKey != null || stored.photoProxyUrl != null || stored.visionModel != null;
    data.settings = { hostName: stored.hostName || "Hugo", tapSounds: stored.tapSounds !== false };
    data.game = migrateRebuys(data.game as Game);
    if (data.game.realMoney !== false) data.game.realMoney = true;
    if (Array.isArray(data.history)) {
      data.history = data.history.map((game) => ({ ...game, realMoney: game.realMoney !== false }));
    }
    const db = data as DB;
    const rosterBefore = Array.isArray(db.roster) ? db.roster.length : 0;
    db.roster = mergeDuplicateRegulars(Array.isArray(db.roster) ? db.roster : []);
    db.rosterFamilies = Array.isArray(db.rosterFamilies) ? db.rosterFamilies.filter(isRosterFamily) : [];
    if (dropKey || db.roster.length !== rosterBefore) {
      try {
        localStorage.setItem(KEY, JSON.stringify(db));
      } catch {
        /* the key is already gone from this session */
      }
    }
    return db;
  } catch {
    return fresh();
  }
}

function migrateRebuys(game: Game): Game {
  const raw = game.rebuys as unknown;
  if (!Array.isArray(raw)) return { ...game, rebuys: [] };
  const legacy: Record<string, number> = {};
  const rebuys = raw.flatMap((item) => {
    if (typeof item === "string") {
      legacy[item] = (legacy[item] ?? 0) + 1;
      return [{ playerId: item, cents: game.buyInCents, chips: { ...(game.stack ?? {}) } }];
    }
    if (item && typeof item === "object" && "playerId" in item) {
      const rec = item as { playerId: string; cents?: number; chips?: Record<string, number> };
      return [
        {
          playerId: String(rec.playerId),
          cents: Number.isFinite(rec.cents) ? Math.trunc(rec.cents as number) : game.buyInCents,
          chips: rec.chips && typeof rec.chips === "object" ? rec.chips : {},
        },
      ];
    }
    return [];
  });
  const players = Object.keys(legacy).length
    ? game.players.map((p) => ({
        ...p,
        buyIns: p.buyIns > 0 ? Math.max(1, p.buyIns - (legacy[p.id] ?? 0)) : p.buyIns,
      }))
    : game.players;
  return {
    ...game,
    rebuys,
    players: players.map((p) => ({
      ...p,
      chipWeights: p.chipWeights ?? {},
      joinedAt: p.joinedAt ?? null,
      openingChips: p.openingChips ?? null,
      cashedOutAt: p.cashedOutAt ?? null,
    })),
    extraColorIds: game.extraColorIds ?? [],
  };
}

function suggestFamilies(saved: RosterFamily[], players: GamePlayer[]): GameFamily[] {
  return saved.flatMap((family) => {
    const memberIds = players
      .filter((player) => family.memberNames.some((name) => name.toLowerCase() === player.name.toLowerCase()))
      .map((player) => player.id);
    return memberIds.length >= 2 ? [{ id: family.id, name: family.name, memberIds }] : [];
  });
}

function syncRosterFamilies(existing: RosterFamily[], families: GameFamily[], players: GamePlayer[]): RosterFamily[] {
  const seated = new Set(players.map((player) => player.name.toLowerCase()));
  const kept = existing.filter((family) => {
    const names = family.memberNames.map((name) => name.toLowerCase());
    const present = names.filter((name) => seated.has(name)).length;
    return present === 0 || present < names.length;
  });
  const next = families
    .filter((family) => family.memberIds.length >= 2)
    .map((family) => ({
      id: family.id,
      name: family.name.trim() || "Family",
      memberNames: family.memberIds
        .map((id) => players.find((player) => player.id === id)?.name)
        .filter((name): name is string => !!name),
    }))
    .filter((family) => family.memberNames.length >= 2);
  return [...kept, ...next];
}

function isRosterFamily(value: unknown): value is RosterFamily {
  if (!value || typeof value !== "object") return false;
  const family = value as RosterFamily;
  return typeof family.id === "string" && typeof family.name === "string" && Array.isArray(family.memberNames) && family.memberNames.every((name) => typeof name === "string");
}

export function isHost(name: string, settings: Settings): boolean {
  return name.trim().toLowerCase() === settings.hostName.trim().toLowerCase() && name.trim().length > 0;
}
