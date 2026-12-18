import { cardKey, fullDeck, rankValue, without, type Card } from "./cards";

export type HandValue = {
  /** 8 straight flush (royal is the ace-high one) down to 0 high card. */
  cat: number;
  score: number;
  name: string;
};

const NAMES = [
  "High card",
  "Pair",
  "Two pair",
  "Three of a kind",
  "Straight",
  "Flush",
  "Full house",
  "Four of a kind",
  "Straight flush",
];

const PACK = 15 ** 5;
const hist = new Uint8Array(15);
const fiveRanks = [0, 0, 0, 0, 0];

/** Higher is better. -1 when there are not 5 to 7 cards. No objects, so the simulator can call it in a loop. */
export function evaluateScore(cards: Card[]): number {
  const n = cards.length;
  if (n < 5 || n > 7) return -1;
  let best = -1;
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      for (let c = b + 1; c < n; c += 1) {
        for (let d = c + 1; d < n; d += 1) {
          for (let e = d + 1; e < n; e += 1) {
            const score = scoreFive(cards[a], cards[b], cards[c], cards[d], cards[e]);
            if (score > best) best = score;
          }
        }
      }
    }
  }
  return best;
}

export function evaluate(cards: Card[]): HandValue | null {
  const packed = evaluateScore(cards);
  if (packed < 0) return null;
  const cat = Math.floor(packed / PACK);
  return { cat, score: packed % PACK, name: NAMES[cat] };
}

export function compareHands(a: HandValue, b: HandValue): number {
  if (a.cat !== b.cat) return a.cat - b.cat;
  return a.score - b.score;
}

export function handName(value: HandValue): string {
  if (value.cat === 8 && value.score === 14) return "Royal flush";
  return value.name;
}

function scoreFive(c0: Card, c1: Card, c2: Card, c3: Card, c4: Card): number {
  const r0 = rankValue(c0.rank);
  const r1 = rankValue(c1.rank);
  const r2 = rankValue(c2.rank);
  const r3 = rankValue(c3.rank);
  const r4 = rankValue(c4.rank);
  const flush = c0.suit === c1.suit && c0.suit === c2.suit && c0.suit === c3.suit && c0.suit === c4.suit;
  fiveRanks[0] = r0;
  fiveRanks[1] = r1;
  fiveRanks[2] = r2;
  fiveRanks[3] = r3;
  fiveRanks[4] = r4;
  fiveRanks.sort((a, b) => b - a);
  const straight = straightHigh(fiveRanks);
  hist.fill(0);
  hist[r0] += 1;
  hist[r1] += 1;
  hist[r2] += 1;
  hist[r3] += 1;
  hist[r4] += 1;
  let g0 = 0;
  let g0n = 0;
  let g1 = 0;
  let g1n = 0;
  let g2 = 0;
  for (let rank = 14; rank >= 2; rank -= 1) {
    const n = hist[rank];
    if (n === 0) continue;
    if (n > g0n || (n === g0n && rank > g0)) {
      g2 = g1;
      g1 = g0;
      g1n = g0n;
      g0 = rank;
      g0n = n;
    } else if (n > g1n || (n === g1n && rank > g1)) {
      g2 = g1;
      g1 = rank;
      g1n = n;
    } else if (rank > g2) {
      g2 = rank;
    }
  }
  if (flush && straight != null) return pack(8, [straight]);
  if (g0n === 4) return pack(7, [g0, g1]);
  if (g0n === 3 && g1n === 2) return pack(6, [g0, g1]);
  if (flush) return pack(5, [fiveRanks[0], fiveRanks[1], fiveRanks[2], fiveRanks[3], fiveRanks[4]]);
  if (straight != null) return pack(4, [straight]);
  if (g0n === 3) return pack(3, [g0, g1, g2]);
  if (g0n === 2 && g1n === 2) {
    const high = Math.max(g0, g1);
    const low = Math.min(g0, g1);
    return pack(2, [high, low, g2]);
  }
  if (g0n === 2) {
    const kicks: number[] = [];
    for (let rank = 14; rank >= 2 && kicks.length < 3; rank -= 1) {
      if (rank !== g0 && hist[rank] > 0) kicks.push(rank);
    }
    return pack(1, [g0, kicks[0] ?? 0, kicks[1] ?? 0, kicks[2] ?? 0]);
  }
  return pack(0, [fiveRanks[0], fiveRanks[1], fiveRanks[2], fiveRanks[3], fiveRanks[4]]);
}

function pack(cat: number, kickers: number[]): number {
  let score = 0;
  for (const kicker of kickers) score = score * 15 + kicker;
  return cat * PACK + score;
}

/** Highest card of the straight, or null. A wheel's high card is 5. */
function straightHigh(ranksDesc: number[]): number | null {
  const uniq = [...new Set(ranksDesc)];
  if (uniq.length < 5) return null;
  for (let i = 0; i <= uniq.length - 5; i += 1) {
    if (uniq[i] - uniq[i + 4] === 4) return uniq[i];
  }
  if (uniq.includes(14) && [5, 4, 3, 2].every((rank) => uniq.includes(rank))) return 5;
  return null;
}

export function deckLeft(used: Card[]): Card[] {
  return without(fullDeck(), used);
}

export function sameCards(a: Card[], b: Card[]): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(cardKey));
  return b.every((card) => keys.has(cardKey(card)));
}
