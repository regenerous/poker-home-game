export const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"] as const;
export const SUITS = ["s", "h", "d", "c"] as const;
export type Rank = (typeof RANKS)[number];
export type Suit = (typeof SUITS)[number];
export type Card = { rank: Rank; suit: Suit };

export const SUIT_SYMBOL: Record<Suit, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };

const RANK_VALUE: Record<Rank, number> = {
  A: 14, K: 13, Q: 12, J: 11, T: 10,
  "9": 9, "8": 8, "7": 7, "6": 6, "5": 5, "4": 4, "3": 3, "2": 2,
};

export function rankValue(rank: Rank): number {
  return RANK_VALUE[rank];
}

export function isRed(suit: Suit): boolean {
  return suit === "h" || suit === "d";
}

export function cardKey(card: Card): string {
  return `${card.rank}${card.suit}`;
}

export function fullDeck(): Card[] {
  const cards: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) cards.push({ rank, suit });
  }
  return cards;
}

export function without(cards: Card[], used: Card[]): Card[] {
  const gone = new Set(used.map(cardKey));
  return cards.filter((card) => !gone.has(cardKey(card)));
}

const RANK_SET = new Set<string>(RANKS);
const SUIT_SET = new Set<string>(SUITS);

function isRank(char: string): char is Rank {
  return RANK_SET.has(char);
}

function isSuit(char: string): char is Suit {
  return SUIT_SET.has(char);
}

export type ParsedHand = {
  ok: boolean;
  hole: Card[];
  board: Card[];
  error: string | null;
};

/**
 * Read a hold'em shorthand line.
 * `k9o`, `AKs`, `109s`, `QQ`, `As 9s` fill the hole.
 * `Qs 7s 2c` fills the flop.
 * `As 9s | Qs 7s 2c` or `As 9s Qs 7s 2c` fills both.
 * A preflop combo with no suits gets real, non-overlapping suits.
 */
export function parseHand(input: string): ParsedHand {
  const cleaned = clean(input);
  if (!cleaned) return { ok: true, hole: [], board: [], error: null };
  const parts = cleaned.split("|").map((part) => part.trim());
  if (parts.length > 2) return fail("Use one | between your hand and the board.");
  try {
    if (parts.length === 2) {
      const hole = take(parseTokens(parts[0]), 2, "hand");
      const board = take(parseTokens(parts[1]), 5, "board");
      assertUnique([...hole, ...board]);
      return { ok: true, hole, board, error: null };
    }
    const tokens = parseTokens(parts[0]);
    const split = splitTokens(tokens);
    assertUnique([...split.hole, ...split.board]);
    return { ok: true, hole: split.hole, board: split.board, error: null };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Can't read that.");
  }
}

/** Every card in the text, in order, with no hole/board split. */
export function parseCards(input: string): Card[] {
  const cleaned = clean(input);
  if (!cleaned) return [];
  return parseTokens(cleaned.replace(/\|/g, " ")).flat();
}

export function formatHand(hole: Card[], board: Card[]): string {
  const left = hole.map(cardKey).join(" ");
  const right = board.map(cardKey).join(" ");
  if (left && right) return `${left} | ${right}`;
  return left || right;
}

function fail(error: string): ParsedHand {
  return { ok: false, hole: [], board: [], error };
}

function clean(input: string): string {
  return input
    .trim()
    .replace(/[♠♤]/g, "s")
    .replace(/[♥♡]/g, "h")
    .replace(/[♦♢]/g, "d")
    .replace(/[♣♧]/g, "c")
    .replace(/10/gi, "T")
    .replace(/[akqjt]/g, (char) => char.toUpperCase())
    .replace(/[SHDC]/g, (char) => char.toLowerCase())
    .replace(/[,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Token = Card[];

function parseTokens(text: string): Token[] {
  if (!text) return [];
  const tokens: Token[] = [];
  const used = new Set<string>();
  let i = 0;
  while (i < text.length) {
    if (text[i] === " ") {
      i += 1;
      continue;
    }
    const rank = text[i];
    if (!isRank(rank)) throw new Error(`Can't read “${text.slice(i, i + 3)}”.`);
    i += 1;
    const next = text[i] ?? "";
    if (isSuit(next)) {
      const card = { rank, suit: next };
      i += 1;
      if (used.has(cardKey(card))) throw new Error(`${cardKey(card)} is already used.`);
      used.add(cardKey(card));
      tokens.push([card]);
      continue;
    }
    if (!isRank(next)) throw new Error("Add a suit, or a second rank like AKs or QQ.");
    const other = next;
    i += 1;
    let flag: "s" | "o" | "" = "";
    if (text[i] === "s" || text[i] === "o") {
      flag = text[i] as "s" | "o";
      i += 1;
    }
    const dealt = dealCombo(rank, other, flag, used);
    for (const card of dealt) used.add(cardKey(card));
    tokens.push(dealt);
  }
  return tokens;
}

function dealCombo(first: Rank, second: Rank, flag: "s" | "o" | "", used: Set<string>): Card[] {
  const order: Suit[] = ["s", "h", "d", "c"];
  if (first === second) {
    if (flag === "s") throw new Error("A pair can't be suited.");
    const free = order.filter((suit) => !used.has(`${first}${suit}`));
    if (free.length < 2) throw new Error(`No suits left for ${first}${first}.`);
    return [
      { rank: first, suit: free[0] },
      { rank: second, suit: free[1] },
    ];
  }
  const suited = flag === "s";
  if (suited) {
    for (const suit of order) {
      if (!used.has(`${first}${suit}`) && !used.has(`${second}${suit}`)) {
        return [
          { rank: first, suit },
          { rank: second, suit },
        ];
      }
    }
    throw new Error(`No suit left for ${first}${second}s.`);
  }
  for (const suit of order) {
    if (used.has(`${first}${suit}`)) continue;
    for (const other of order) {
      if (other === suit || used.has(`${second}${other}`)) continue;
      return [
        { rank: first, suit },
        { rank: second, suit: other },
      ];
    }
  }
  throw new Error(`No suits left for ${first}${second}.`);
}

function splitTokens(tokens: Token[]): { hole: Card[]; board: Card[] } {
  if (tokens.length === 0) return { hole: [], board: [] };
  const singles = tokens.every((token) => token.length === 1);
  if (!singles) {
    const hole = take([tokens[0]], 2, "hand");
    const board = take(tokens.slice(1), 5, "board");
    return { hole, board };
  }
  const cards = tokens.flat();
  if (cards.length <= 2) return { hole: cards, board: [] };
  if (cards.length === 3) return { hole: [], board: cards };
  return { hole: cards.slice(0, 2), board: take([cards.slice(2)], 5, "board") };
}

function take(tokens: Token[], max: number, label: string): Card[] {
  const cards = tokens.flat();
  if (cards.length > max) throw new Error(`The ${label} can only take ${max} cards.`);
  return cards;
}

function assertUnique(cards: Card[]) {
  const seen = new Set<string>();
  for (const card of cards) {
    const key = cardKey(card);
    if (seen.has(key)) throw new Error(`${key} is already used.`);
    seen.add(key);
  }
}
