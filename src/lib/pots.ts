export type PotEntrant = {
  id: string;
  name: string;
  /** Whole chips this player put into the hand. */
  putIn: number;
  folded: boolean;
};

export type PotAward = {
  playerId: string;
  amount: number;
};

export type BuiltPot = {
  name: string;
  amount: number;
  eligibleIds: string[];
  winnerIds: string[];
  awards: PotAward[];
};

export type PlayerPayout = {
  playerId: string;
  amount: number;
  returned: number;
  parts: { pot: string; amount: number }[];
};

export type PotSplit = {
  pots: BuiltPot[];
  returned: { playerId: string; amount: number }[];
  payouts: PlayerPayout[];
  total: number;
  /** How an odd chip was assigned, when a split left a remainder. */
  oddChip: "button" | "seat" | null;
};

type Layer = {
  amount: number;
  eligibleIds: string[];
};

/** Split a hand into main and side pots and award each pot. Does not touch any ledger. */
export function settlePots(
  players: PotEntrant[],
  ranks: string[][],
  buttonId: string | null,
  startingPot = 0,
): PotSplit {
  const entrants = players.map((player) => ({
    ...player,
    putIn: Math.max(0, Math.trunc(player.putIn)),
  }));
  const dead = Math.max(0, Math.trunc(startingPot));
  const total = entrants.reduce((sum, player) => sum + player.putIn, 0) + dead;
  const returned = uncalledReturns(entrants);
  const effective = entrants.map((player) => {
    const back = returned.find((row) => row.playerId === player.id)?.amount ?? 0;
    return { ...player, putIn: player.putIn - back };
  });

  const layers = withStartingPot(buildLayers(effective), effective, dead);
  const merged = mergeLayers(layers);
  const pots = merged.map((layer, index) => awardPot(layer, index, effective, ranks, buttonId, entrants));
  const oddChip = pots.some((pot) => pot.winnerIds.length > 1 && pot.amount % pot.winnerIds.length !== 0)
    ? buttonId && entrants.some((player) => player.id === buttonId)
      ? "button"
      : "seat"
    : null;

  const payouts = entrants.map((player) => {
    const parts = pots.flatMap((pot) => {
      const award = pot.awards.find((row) => row.playerId === player.id);
      return award && award.amount > 0 ? [{ pot: pot.name, amount: award.amount }] : [];
    });
    const back = returned.find((row) => row.playerId === player.id)?.amount ?? 0;
    return {
      playerId: player.id,
      amount: parts.reduce((sum, part) => sum + part.amount, 0) + back,
      returned: back,
      parts,
    };
  });

  return { pots, returned, payouts, total, oddChip };
}

export function formatPot(amount: number): string {
  return Math.trunc(amount).toLocaleString("en-US");
}

export const POT_STREETS = ["Preflop", "Flop", "Turn", "River"] as const;

/** A player's pot contribution is the sum of the streets entered for them. */
export function chipsFromStreets(streets: readonly number[]): number {
  return streets.reduce((sum, amount) => sum + Math.max(0, Math.trunc(amount)), 0);
}

/** Sum only the starting street and the streets after it. */
export function chipsFromStreet(streets: readonly number[], startStreet: number): number {
  const start = Math.max(0, Math.min(POT_STREETS.length - 1, Math.trunc(startStreet)));
  return chipsFromStreets(streets.slice(start));
}

/** Drop bets on streets before the all-in street so a hidden amount cannot count. */
export function clearStreetsBefore(streets: readonly string[], startStreet: number): string[] {
  const start = Math.max(0, Math.min(POT_STREETS.length - 1, Math.trunc(startStreet)));
  return streets.map((amount, index) => (index < start ? "" : amount));
}

function uncalledReturns(players: PotEntrant[]): { playerId: string; amount: number }[] {
  const funded = players.filter((player) => player.putIn > 0).sort((a, b) => b.putIn - a.putIn);
  if (funded.length === 0) return [];
  const top = funded[0].putIn;
  const matched = funded.length === 1 ? 0 : funded[1].putIn;
  if (funded.filter((player) => player.putIn === top).length !== 1 || top <= matched) return [];
  return [{ playerId: funded[0].id, amount: top - matched }];
}

/** Dead chips already in the pot. Every player still in the hand can win them. */
function withStartingPot(layers: Layer[], players: PotEntrant[], startingPot: number): Layer[] {
  if (startingPot <= 0) return layers;
  const eligibleIds = players.filter((player) => !player.folded).map((player) => player.id);
  return [{ amount: startingPot, eligibleIds }, ...layers];
}

function buildLayers(players: PotEntrant[]): Layer[] {
  const levels = [...new Set(players.map((player) => player.putIn).filter((amount) => amount > 0))].sort((a, b) => a - b);
  const layers: Layer[] = [];
  let previous = 0;
  for (const level of levels) {
    const reached = players.filter((player) => player.putIn >= level);
    const amount = (level - previous) * reached.length;
    const eligibleIds = reached.filter((player) => !player.folded).map((player) => player.id);
    if (amount > 0) layers.push({ amount, eligibleIds });
    previous = level;
  }
  return layers;
}

function mergeLayers(layers: Layer[]): Layer[] {
  const merged: Layer[] = [];
  for (const layer of layers) {
    const last = merged[merged.length - 1];
    if (last && sameIds(last.eligibleIds, layer.eligibleIds)) last.amount += layer.amount;
    else merged.push({ amount: layer.amount, eligibleIds: layer.eligibleIds.slice() });
  }
  return merged;
}

function awardPot(
  layer: Layer,
  index: number,
  players: PotEntrant[],
  ranks: string[][],
  buttonId: string | null,
  seatOrder: PotEntrant[],
): BuiltPot {
  const name = index === 0 ? "Main pot" : `Side pot ${index}`;
  let eligibleIds = layer.eligibleIds;
  if (eligibleIds.length === 0) {
    const survivor = players.find((player) => !player.folded && player.putIn > 0);
    eligibleIds = survivor ? [survivor.id] : [];
  }
  const winners = bestEligible(eligibleIds, ranks, players);
  const awards = splitAmount(layer.amount, winners, seatOrder, buttonId);
  return { name, amount: layer.amount, eligibleIds, winnerIds: winners, awards };
}

function bestEligible(eligibleIds: string[], ranks: string[][], players: PotEntrant[]): string[] {
  const eligible = new Set(eligibleIds);
  for (const group of ranks) {
    const winners = group.filter((id) => eligible.has(id));
    if (winners.length > 0) return winners;
  }
  const fallback = players.filter((player) => eligible.has(player.id) && !player.folded).map((player) => player.id);
  return fallback;
}

function splitAmount(amount: number, winnerIds: string[], seatOrder: PotEntrant[], buttonId: string | null): PotAward[] {
  if (winnerIds.length === 0 || amount <= 0) return [];
  const base = Math.floor(amount / winnerIds.length);
  let extra = amount % winnerIds.length;
  const order = oddChipOrder(seatOrder, buttonId).filter((id) => winnerIds.includes(id));
  const awards = new Map(winnerIds.map((id) => [id, base]));
  for (const id of order) {
    if (extra <= 0) break;
    awards.set(id, (awards.get(id) ?? 0) + 1);
    extra -= 1;
  }
  return winnerIds.map((id) => ({ playerId: id, amount: awards.get(id) ?? 0 }));
}

function oddChipOrder(players: PotEntrant[], buttonId: string | null): string[] {
  const ids = players.map((player) => player.id);
  const at = buttonId ? ids.indexOf(buttonId) : -1;
  if (at < 0) return ids;
  return [...ids.slice(at + 1), ...ids.slice(0, at + 1)];
}

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/** Chips of one player that landed in each pot, after any uncalled return. */
export function contributionLayers(
  players: PotEntrant[],
  playerId: string,
  startingPot = 0,
): { potIndex: number; amount: number }[] {
  const entrants = players.map((player) => ({ ...player, putIn: Math.max(0, Math.trunc(player.putIn)) }));
  const backs = uncalledReturns(entrants);
  const effective = entrants.map((player) => ({
    ...player,
    putIn: player.putIn - (backs.find((row) => row.playerId === player.id)?.amount ?? 0),
  }));
  const player = effective.find((row) => row.id === playerId);
  if (!player) return [];
  const raw = buildLayers(effective);
  const levels = [...new Set(effective.map((row) => row.putIn).filter((amount) => amount > 0))].sort((a, b) => a - b);
  const segments: { potIndex: number; amount: number }[] = [];
  let previous = 0;
  let potIndex = 0;
  raw.forEach((layer, index) => {
    if (index > 0 && !sameIds(layer.eligibleIds, raw[index - 1].eligibleIds)) potIndex += 1;
    const level = levels[index];
    const slice = level - previous;
    previous = level;
    if (player.putIn < level) return;
    const last = segments[segments.length - 1];
    if (last && last.potIndex === potIndex) last.amount += slice;
    else segments.push({ potIndex, amount: slice });
  });
  const returned = backs.find((row) => row.playerId === playerId)?.amount ?? 0;
  if (returned > 0) segments.push({ potIndex: -1, amount: returned });
  const shift = startingPotShiftsSides(effective, startingPot) ? 1 : 0;
  if (shift === 0) return segments;
  return segments.map((segment) => (segment.potIndex < 0 ? segment : { ...segment, potIndex: segment.potIndex + shift }));
}

/** True when the starting pot is its own main pot, so later pots move down one. */
export function startingPotShiftsSides(players: PotEntrant[], startingPot: number): boolean {
  const dead = Math.max(0, Math.trunc(startingPot));
  if (dead <= 0) return false;
  const liveIds = players.filter((player) => !player.folded).map((player) => player.id);
  const merged = mergeLayers(buildLayers(players));
  return merged.length === 0 || !sameIds(merged[0].eligibleIds, liveIds);
}
