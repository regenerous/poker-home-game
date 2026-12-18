import { formatChips } from "./blinds";
import { cardKey, rankValue, type Card } from "./cards";
import { handCode, rangeTier } from "./ranges";
import { readDraw, type DrawRead } from "./draws";
import { deckLeft, evaluate, evaluateScore, handName, type HandValue } from "./eval";

export type Street = "preflop" | "flop" | "turn" | "river";

export const STREET_BOARD: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };

export const NEXT_STREET: Record<Street, Street | null> = {
  preflop: "flop",
  flop: "turn",
  turn: "river",
  river: null,
};

export type Action = "FOLD" | "CHECK" | "CALL" | "BET" | "RAISE";

export type Decision =
  | { ready: false; prompt: string }
  | {
      ready: true;
      action: Action;
      amountCents: number;
      cheap: boolean;
      title: string;
      equity: number;
      needed: number;
      hit: number;
      outs: number;
      draw: string | null;
      made: string | null;
      detail: string;
      barLabel: string;
      barValue: number;
      activePlayers: number;
      street: Street;
    };

export type DecideInput = {
  street: Street;
  hole: Card[];
  board: Card[];
  potCents: number;
  toCallCents: number;
  position: string;
  /** Players who have not folded, including the hero. */
  activePlayers: number;
  bbCents?: number;
  /** Stable seed so the same spot does not flicker. */
  seed?: number;
};

/**
 * Equity you need to call.
 * Pot is the money in the middle before the current bet.
 * The bet is added, then the call: toCall / (pot + 2 × toCall).
 * $10 into a $20 pot is $10 into $30, making $40, which is 25%.
 */
export function neededEquity(potCents: number, toCallCents: number): number {
  if (toCallCents <= 0) return 0;
  const pot = Math.max(0, Math.trunc(potCents));
  const call = Math.trunc(toCallCents);
  return call / (pot + 2 * call);
}

/** Pot after a called bet, ready for the next street. */
export function potAfterCall(potCents: number, toCallCents: number): number {
  return Math.max(0, Math.trunc(potCents)) + 2 * Math.max(0, Math.trunc(toCallCents));
}

export function decide(input: DecideInput): Decision {
  const hole = input.hole.filter(Boolean);
  const board = input.board.filter(Boolean);
  const need = STREET_BOARD[input.street];
  if (hole.length < 2) return { ready: false, prompt: "Enter your two cards." };
  if (board.length < need) {
    const left = need - board.length;
    return { ready: false, prompt: `Enter ${left} more board card${left === 1 ? "" : "s"}.` };
  }
  const active = Math.max(1, input.activePlayers);
  const opponents = active - 1;
  const pot = Math.max(0, Math.trunc(input.potCents));
  const toCall = Math.max(0, Math.trunc(input.toCallCents));
  const needed = neededEquity(pot, toCall);
  const bb = Math.max(0, Math.trunc(input.bbCents ?? 0));
  if (opponents === 0) {
    return ready({
      input,
      action: "CHECK",
      amountCents: 0,
      cheap: false,
      equity: 1,
      needed: 0,
      hit: 0,
      outs: 0,
      draw: null,
      made: null,
      barLabel: "Your win",
      barValue: 1,
      detail: "Everyone else folded. The pot is yours.",
      active,
    });
  }

  const seed = input.seed ?? hashSeed(`${hole.map(cardKey).join("")}|${board.map(cardKey).join("")}|${opponents}|${pot}|${toCall}`);
  const equity = winEquity(hole, board.slice(0, 5), opponents, seed, opponents >= 6 ? 1000 : 1600);
  const draw = input.street === "preflop" ? emptyDraw() : readDraw(hole, board.slice(0, 5));
  const madeValue = board.length >= 3 ? evaluate([...hole, ...board.slice(0, 5)]) : null;
  const made = madeValue ? handName(madeValue).toLowerCase() : null;
  const metric = Math.max(equity, draw.hit);
  const barValue = equity;
  const barLabel = "Your win";

  if (input.street === "preflop") {
    return preflop({ input, hole, pot, toCall, needed, equity, bb, active, barLabel, barValue, metric });
  }
  return postflop({
    input,
    pot,
    toCall,
    needed,
    equity,
    metric,
    bb,
    active,
    draw,
    made,
    madeValue,
    barLabel,
    barValue,
  });
}

/** Win equity including half of ties. Exact on the river against one player; otherwise a seeded Monte Carlo. */
export function winEquity(hole: Card[], board: Card[], opponents: number, seed: number, iterations = 2000): number {
  if (hole.length !== 2) return 0;
  if (opponents <= 0) return 1;
  const deck = deckLeft([...hole, ...board]);
  const missing = 5 - board.length;
  if (missing === 0 && opponents === 1) return exactShowdown(hole, board, deck);
  const rng = mulberry32(seed);
  let acc = 0;
  const loops = Math.max(200, iterations);
  for (let i = 0; i < loops; i += 1) {
    const drawn = sample(deck, missing + opponents * 2, rng);
    const full = [...board, ...drawn.slice(0, missing)];
    const hero = evaluateScore([...hole, ...full]);
    if (hero < 0) continue;
    let beaten = false;
    let ties = 0;
    for (let o = 0; o < opponents; o += 1) {
      const start = missing + o * 2;
      const opp = evaluateScore([...drawn.slice(start, start + 2), ...full]);
      if (opp < 0) continue;
      if (opp > hero) {
        beaten = true;
        break;
      }
      if (opp === hero) ties += 1;
    }
    if (!beaten) acc += 1 / (1 + ties);
  }
  return acc / loops;
}

function exactShowdown(hole: Card[], board: Card[], deck: Card[]): number {
  const hero = evaluateScore([...hole, ...board]);
  if (hero < 0) return 0;
  let win = 0;
  let tie = 0;
  let total = 0;
  for (let i = 0; i < deck.length; i += 1) {
    for (let j = i + 1; j < deck.length; j += 1) {
      total += 1;
      const opp = evaluateScore([deck[i], deck[j], ...board]);
      if (opp < 0) continue;
      if (hero > opp) win += 1;
      else if (hero === opp) tie += 1;
    }
  }
  return total === 0 ? 0 : (win + tie / 2) / total;
}

function preflop(args: {
  input: DecideInput;
  hole: Card[];
  pot: number;
  toCall: number;
  needed: number;
  equity: number;
  bb: number;
  active: number;
  barLabel: string;
  barValue: number;
  metric: number;
}): Decision {
  const { input, hole, pot, toCall, needed, equity, bb, active, barLabel, barValue } = args;
  const label = holeWords(hole);
  const where = `${input.position} with ${active} player${active === 1 ? "" : "s"} still in`;
  const tier = rangeTier(hole, input.position, active);
  const ahead = pricedIn(equity, needed);
  const cheapPrice = toCall === 0 || percent(needed) <= 28 || (bb > 0 && toCall <= bb);
  const base = { input, equity, needed, hit: 0, outs: 0, draw: null, made: null, barLabel, barValue, active };
  const price = priceLine(pot, toCall, needed);

  if (toCall === 0) {
    if (tier === "raise") {
      const amount = openSize(pot, bb);
      return ready({
        ...base,
        action: "RAISE",
        amountCents: amount,
        cheap: false,
        detail: `${label} is in the raising range from the ${where}. You win about ${pct(equity)} against random hands. Raise to ${formatChips(amount)}.`,
      });
    }
    return ready({
      ...base,
      action: "CHECK",
      amountCents: 0,
      cheap: tier === "cheap",
      detail:
        tier === "cheap"
          ? `${label} is playable from the ${where} when it is cheap. Nothing to call, so check.`
          : `${label} is not a raise from the ${where}. Check while it is free.`,
    });
  }

  if (tier === "raise" && cheapPrice && !premium(hole)) {
    return ready({
      ...base,
      action: "CALL",
      amountCents: toCall,
      cheap: false,
      detail: `${price} ${label} is in the raising range from the ${where}, and you win about ${pct(equity)}, ahead of the ${pct(needed)} you need. The price is small enough to call.`,
    });
  }
  if (tier === "raise" && cheapPrice) {
    const amount = openSize(pot, bb);
    return ready({
      ...base,
      action: "RAISE",
      amountCents: amount,
      cheap: false,
      detail: `${price} ${label} is a raise from the ${where}, and you win about ${pct(equity)}, which clears that price. Raise to ${formatChips(amount)}.`,
    });
  }
  if (tier === "raise" && ahead && premium(hole)) {
    const amount = raiseTo(pot, toCall);
    return ready({
      ...base,
      action: "RAISE",
      amountCents: amount,
      cheap: false,
      detail: `${price} ${label} is strong enough to re-raise from the ${where}. You win about ${pct(equity)}. Raise to ${formatChips(amount)}.`,
    });
  }
  if (ahead && (tier !== "fold" || cheapPrice || percent(equity) >= percent(needed) + 8)) {
    return ready({
      ...base,
      action: "CALL",
      amountCents: toCall,
      cheap: tier === "cheap" || tier === "fold",
      detail: `${price} ${label} wins about ${pct(equity)} from the ${where}, ahead of the ${pct(needed)} you need, so call.`,
    });
  }
  if (!ahead) {
    return ready({
      ...base,
      action: "FOLD",
      amountCents: 0,
      cheap: false,
      detail: `${price} ${label} from the ${where} wins about ${pct(equity)}. That is under the ${pct(needed)} this call needs. Fold.`,
    });
  }
  return ready({
    ...base,
    action: "FOLD",
    amountCents: 0,
    cheap: false,
    detail: `${price} ${label} wins about ${pct(equity)}, which does beat the ${pct(needed)} price on raw equity, but it is a weak offsuit hand out of position that misses most flops. A big raise is the wrong price to continue. Fold.`,
  });
}

function premium(hole: Card[]): boolean {
  const code = handCode(hole);
  return code === "AA" || code === "KK" || code === "QQ" || code === "AKs" || code === "AKo";
}

function percent(n: number): number {
  return Math.round(n * 100);
}

/** The prose must not call a price short when the shown chance already clears it. */
export function explanationAgrees(decision: Decision): boolean {
  if (!decision.ready) return true;
  const shown = percent(Math.max(decision.barValue, decision.equity, decision.hit));
  const need = percent(decision.needed);
  if (shown < need) return true;
  return !/not enough|short of|under the \d+%|loses money/i.test(decision.detail);
}

function postflop(args: {
  input: DecideInput;
  pot: number;
  toCall: number;
  needed: number;
  equity: number;
  metric: number;
  bb: number;
  active: number;
  draw: DrawRead;
  made: string | null;
  madeValue: HandValue | null;
  barLabel: string;
  barValue: number;
}): Decision {
  const { input, pot, toCall, needed, equity, bb, active, draw, made, madeValue } = args;
  const have = holding(made, draw);
  const base = {
    input,
    equity,
    needed,
    hit: draw.hit,
    outs: draw.outs,
    draw: draw.detail,
    made,
    barLabel: "Your win",
    barValue: equity,
    active,
  };
  if (toCall === 0) {
    const bet = shouldBet(equity, draw.outs, madeValue);
    if (bet) {
      const amount = betAmount(pot, equity, draw.outs, bb);
      const why = draw.detail && equity < 0.55 ? `${draw.detail}. A half-pot bet charges the field while you still have outs.` : `You have ${have} and win about ${pct(equity)} of the time against ${active - 1} player${active - 1 === 1 ? "" : "s"}.`;
      return ready({ ...base, action: "BET", amountCents: amount, cheap: false, detail: `${why} Bet ${formatChips(amount)}.` });
    }
    return ready({
      ...base,
      action: "CHECK",
      amountCents: 0,
      cheap: false,
      detail: `Nothing to call. ${sentence(have)} is not worth a bet into ${active - 1} player${active - 1 === 1 ? "" : "s"} yet. Check. You win about ${pct(equity)} if it gets checked through.`,
    });
  }
  const price = priceLine(pot, toCall, needed);
  const strong = !!madeValue && madeValue.cat >= 2 && equity >= needed + 0.12;
  if (strong) {
    const amount = raiseTo(pot, toCall);
    return ready({
      ...base,
      action: "RAISE",
      amountCents: amount,
      cheap: false,
      detail: `${price} You have ${have} and win about ${pct(equity)}. Raise to ${formatChips(amount)}.`,
    });
  }
  const drawNote = draw.detail ? `${draw.detail}. ` : "";
  if (pricedIn(equity, needed)) {
    const drawBit = draw.label ? `You'll get there by the river about ${pct(draw.hit)} of the time. ` : "";
    return ready({
      ...base,
      action: "CALL",
      amountCents: toCall,
      cheap: false,
      detail: `${drawNote}${drawBit}${price} You win about ${pct(equity)}, ahead of the ${pct(needed)} you need, so calling wins money long-term.`,
    });
  }
  if (draw.label && pricedIn(draw.hit, needed)) {
    return ready({
      ...base,
      action: "CALL",
      amountCents: toCall,
      cheap: false,
      detail: `${drawNote}${price} You'll get there by the river about ${pct(draw.hit)} of the time, which clears the ${pct(needed)} you need. You win about ${pct(equity)} if it goes to showdown. Call.`,
    });
  }
  const both = draw.label ? `${drawNote}You win about ${pct(equity)}, and the draw gets there ${pct(draw.hit)} of the time.` : `You win about ${pct(equity)} with ${have}.`;
  return ready({
    ...base,
    action: "FOLD",
    amountCents: 0,
    cheap: false,
    detail: `${price} ${both} That is under the ${pct(needed)} this call needs. Fold.`,
  });
}

function holding(made: string | null, draw: DrawRead): string {
  if (made === "high card") return "high card";
  if (made) return `a ${made}`;
  if (draw.label) return `a ${draw.label.toLowerCase()}`;
  return "this hand";
}

function shouldBet(equity: number, outs: number, made: HandValue | null): boolean {
  if (made && made.cat >= 2 && equity >= 0.45) return true;
  if (equity >= 0.58) return true;
  if (outs >= 8 && equity >= 0.32) return true;
  return false;
}

function betAmount(pot: number, equity: number, outs: number, bb: number): number {
  const frac = equity >= 0.7 ? 0.75 : 0.5;
  const min = bb > 0 ? bb : 100;
  if (pot <= 0) return Math.max(min, outs >= 8 ? min : min * 2);
  return Math.max(min, roundBlind(Math.round(pot * frac), bb));
}

function openSize(pot: number, bb: number): number {
  if (bb > 0) return bb * 3;
  if (pot > 0) return Math.max(100, pot);
  return 300;
}

function raiseTo(pot: number, toCall: number): number {
  return Math.max(toCall + 100, pot + 3 * toCall);
}

function roundBlind(cents: number, bb: number): number {
  if (bb <= 0) return Math.max(0, Math.round(cents));
  return Math.max(bb, Math.round(cents / bb) * bb);
}

function priceLine(pot: number, toCall: number, needed: number): string {
  const after = pot + toCall;
  const total = after + toCall;
  return `${formatChips(toCall)} into a ${formatChips(after)} pot makes it ${formatChips(total)}, so you need ${pct(needed)}.`;
}

function pct(n: number): string {
  return `${percent(n)}%`;
}

function pricedIn(shown: number, needed: number): boolean {
  return percent(shown) >= percent(needed);
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function ready(partial: {
  input: DecideInput;
  action: Action;
  amountCents: number;
  cheap: boolean;
  equity: number;
  needed: number;
  hit: number;
  outs: number;
  draw: string | null;
  made: string | null;
  barLabel: string;
  barValue: number;
  detail: string;
  active: number;
}): Decision {
  const title =
    partial.action === "FOLD"
      ? "FOLD"
      : partial.action === "CHECK"
        ? "CHECK"
        : partial.action === "CALL"
          ? `CALL ${formatChips(partial.amountCents)}${partial.cheap ? " · IF CHEAP" : ""}`
          : partial.action === "BET"
            ? `BET ${formatChips(partial.amountCents)}`
            : `RAISE to ${formatChips(partial.amountCents)}`;
  return {
    ready: true,
    action: partial.action,
    amountCents: partial.amountCents,
    cheap: partial.cheap,
    title,
    equity: partial.equity,
    needed: partial.needed,
    hit: partial.hit,
    outs: partial.outs,
    draw: partial.draw,
    made: partial.made,
    detail: partial.detail,
    barLabel: partial.barLabel,
    barValue: partial.barValue,
    activePlayers: partial.active,
    street: partial.input.street,
  };
}

function emptyDraw(): DrawRead {
  return { outs: 0, cardsToCome: 0, hit: 0, label: null, suit: null, nut: false, overcards: 0, detail: null };
}

const RANK_WORD: Record<string, string> = {
  A: "aces", K: "kings", Q: "queens", J: "jacks", T: "tens",
  "9": "nines", "8": "eights", "7": "sevens", "6": "sixes", "5": "fives", "4": "fours", "3": "threes", "2": "twos",
};
const RANK_ONE: Record<string, string> = {
  A: "ace", K: "king", Q: "queen", J: "jack", T: "ten",
  "9": "nine", "8": "eight", "7": "seven", "6": "six", "5": "five", "4": "four", "3": "three", "2": "two",
};

function holeWords(hole: Card[]): string {
  const [a, b] = [...hole].sort((x, y) => rankValue(y.rank) - rankValue(x.rank));
  if (a.rank === b.rank) return `A pair of ${RANK_WORD[a.rank]}`;
  const suited = a.suit === b.suit ? "suited" : "offsuit";
  return `${cap(RANK_ONE[a.rank])}-${RANK_ONE[b.rank]} ${suited}`;
}

function cap(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sample(deck: Card[], count: number, rng: () => number): Card[] {
  const copy = deck.slice();
  const n = Math.min(count, copy.length);
  for (let i = 0; i < n; i += 1) {
    const j = i + Math.floor(rng() * (copy.length - i));
    const swap = copy[i];
    copy[i] = copy[j];
    copy[j] = swap;
  }
  return copy.slice(0, n);
}
