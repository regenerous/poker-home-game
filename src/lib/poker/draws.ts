import { cardKey, isRed, SUIT_SYMBOL, type Card, type Suit } from "./cards";
import { compareHands, deckLeft, evaluate, type HandValue } from "./eval";

export type DrawRead = {
  outs: number;
  /** Cards still to come: 2 on the flop, 1 on the turn, 0 on the river. */
  cardsToCome: number;
  /** Chance the draw completes by the river, using the unseen-card formula. */
  hit: number;
  label: string | null;
  suit: Suit | null;
  nut: boolean;
  overcards: number;
  detail: string | null;
};

/** Chance `outs` unseen cards appear in the next 1 or 2 cards. Flop uses 47 unseen; turn uses 46. */
export function hitChance(outs: number, cardsToCome: number): number {
  if (outs <= 0 || cardsToCome <= 0) return 0;
  if (cardsToCome === 1) return Math.min(1, outs / 46);
  const unseen = 47;
  const miss = unseen - outs;
  if (miss <= 0) return 1;
  return 1 - (miss / unseen) * ((miss - 1) / (unseen - 1));
}

export function readDraw(hole: Card[], board: Card[]): DrawRead {
  const cardsToCome = Math.max(0, 5 - board.length);
  const empty: DrawRead = { outs: 0, cardsToCome, hit: 0, label: null, suit: null, nut: false, overcards: 0, detail: null };
  if (hole.length !== 2 || (board.length !== 3 && board.length !== 4)) return empty;

  const known = [...hole, ...board];
  const current = evaluate(known);
  const deck = deckLeft(known);
  const flush = flushDraw(hole, board, deck, current);
  const flushIds = new Set(flush.cards.map(cardKey));
  const straight = straightDraw(hole, board, deck, current).filter((card) => !flushIds.has(cardKey(card)));
  const set = setDraw(hole, deck, current).filter((card) => !flushIds.has(cardKey(card)) && !straight.some((other) => cardKey(other) === cardKey(card)));
  const outs = flush.cards.length + straight.length + set.length;
  const overcards = overcardCount(hole, board, current);

  let label: string | null = null;
  if (flush.cards.length > 0 && straight.length > 0) label = "Combo draw";
  else if (flush.cards.length > 0) label = flush.nut ? "Nut flush draw" : "Flush draw";
  else if (straight.length >= 8) label = "Open-ended straight draw";
  else if (straight.length > 0) label = straight.length === 4 ? "Gutshot" : "Straight draw";
  else if (set.length > 0) label = "Set draw";

  const suitNote = flush.suit ? ` (any ${SUIT_SYMBOL[flush.suit]})` : "";
  const detail = label ? `${label}, ${outs} out${outs === 1 ? "" : "s"}${suitNote}` : overcards === 2 ? "Two overcards" : null;

  return {
    outs,
    cardsToCome,
    hit: hitChance(outs, cardsToCome),
    label,
    suit: flush.suit,
    nut: flush.nut,
    overcards,
    detail,
  };
}

function flushDraw(hole: Card[], board: Card[], deck: Card[], current: HandValue | null): { cards: Card[]; suit: Suit | null; nut: boolean } {
  if (current && current.cat >= 5) return { cards: [], suit: null, nut: false };
  const counts = new Map<Suit, number>();
  for (const card of [...hole, ...board]) counts.set(card.suit, (counts.get(card.suit) ?? 0) + 1);
  const suit = [...counts.entries()].find(([, n]) => n === 4)?.[0];
  if (!suit || !hole.some((card) => card.suit === suit)) return { cards: [], suit: null, nut: false };
  const cards = deck.filter((card) => card.suit === suit);
  const heroHigh = Math.max(...hole.filter((card) => card.suit === suit).map((card) => rankOf(card)));
  const boardHigher = board.some((card) => card.suit === suit && rankOf(card) > heroHigh);
  return { cards, suit, nut: !boardHigher && heroHigh === 14 };
}

function straightDraw(hole: Card[], board: Card[], deck: Card[], current: HandValue | null): Card[] {
  if (current && current.cat >= 4) return [];
  const outs: Card[] = [];
  for (const card of deck) {
    const next = evaluate([...hole, ...board, card]);
    if (!next) continue;
    if (next.cat === 4 || next.cat === 8) {
      if (!current || compareHands(next, current) > 0) outs.push(card);
    }
  }
  return outs;
}

function setDraw(hole: Card[], deck: Card[], current: HandValue | null): Card[] {
  if (hole[0].rank !== hole[1].rank) return [];
  if (current && current.cat >= 3) return [];
  return deck.filter((card) => card.rank === hole[0].rank);
}

function overcardCount(hole: Card[], board: Card[], current: HandValue | null): number {
  if (!current || current.cat >= 1) return 0;
  const boardHigh = Math.max(...board.map(rankOf));
  return hole.filter((card) => rankOf(card) > boardHigh).length;
}

function rankOf(card: Card): number {
  return "23456789TJQKA".indexOf(card.rank) + 2;
}

export function suitPaint(suit: Suit | null): string {
  if (!suit) return "#dbe7e0";
  return isRed(suit) ? "#ff6259" : "#dbe7e0";
}
