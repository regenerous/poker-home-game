import { rankValue, type Card } from "./cards";

/** Seat groups from the Hold'em Street by Street lesson charts. */
export type SeatGroup = "early" | "middle" | "late" | "blinds";
export type RangeTier = "raise" | "cheap" | "fold";

type SeatDef = { label: string; group: SeatGroup };
type RangePair = { raise: string[]; cheap: string[] };

const TABLE: Record<number, SeatDef[]> = {
  9: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "UTG", group: "early" },
    { label: "UTG+1", group: "early" },
    { label: "UTG+2", group: "early" },
    { label: "LJ", group: "middle" },
    { label: "HJ", group: "middle" },
    { label: "CO", group: "late" },
  ],
  8: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "UTG", group: "early" },
    { label: "UTG+1", group: "early" },
    { label: "LJ", group: "middle" },
    { label: "HJ", group: "middle" },
    { label: "CO", group: "late" },
  ],
  7: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "UTG", group: "early" },
    { label: "LJ", group: "middle" },
    { label: "HJ", group: "middle" },
    { label: "CO", group: "late" },
  ],
  6: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "LJ", group: "middle" },
    { label: "HJ", group: "middle" },
    { label: "CO", group: "late" },
  ],
  5: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "HJ", group: "middle" },
    { label: "CO", group: "late" },
  ],
  4: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
    { label: "CO", group: "late" },
  ],
  3: [
    { label: "BTN", group: "late" },
    { label: "SB", group: "blinds" },
    { label: "BB", group: "blinds" },
  ],
  2: [
    { label: "BTN/SB", group: "late" },
    { label: "BB", group: "blinds" },
  ],
};

const words = (text: string) => text.split(" ").filter((part) => part.length > 0);

const RANGES: Record<number, Partial<Record<SeatGroup, RangePair>>> = {
  9: {
    early: { raise: words("AA KK QQ JJ TT 99 88 77 AKs AQs AJs AKo AQo KQs"), cheap: words("66 55 44 33 22 ATs JTs T9s KQo") },
    middle: { raise: words("AA KK QQ JJ TT 99 88 77 AKs AQs AJs KQs AKo AQo AJo KQo"), cheap: words("66 55 44 33 22 ATs A9s A8s A7s A6s A5s A4s A3s A2s KJs QJs JTs T9s 98s") },
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs QJs QTs JTs T9s 98s 87s AKo AQo AJo ATo A9o KQo KJo QJo"), cheap: words("K9s Q9s J9s 76s 65s A8o A7o A6o A5o A4o A3o A2o KTo QTo JTo") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 AKs AQs AJs KQs AKo AQo"), cheap: words("66 55 44 33 22 ATs A9s A8s A7s A6s A5s A4s A3s A2s KJs QJs JTs T9s 98s AJo KQo") },
  },
  8: {
    early: { raise: words("AA KK QQ JJ TT 99 88 77 AKs AQs AJs ATs KQs AKo AQo AJo"), cheap: words("66 55 44 33 22 KJs QJs JTs T9s KQo") },
    middle: { raise: words("AA KK QQ JJ TT 99 88 77 66 AKs AQs AJs ATs KQs KJs AKo AQo AJo KQo"), cheap: words("55 44 33 22 A9s A8s A7s A6s A5s A4s A3s A2s QJs JTs T9s 98s 87s ATo") },
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s QJs QTs JTs T9s 98s 87s 76s AKo AQo AJo ATo A9o KQo KJo QJo JTo"), cheap: words("Q9s J9s T8s 65s 54s A8o A7o A6o A5o A4o A3o A2o KTo QTo") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 AKs AQs AJs ATs KQs AKo AQo AJo"), cheap: words("66 55 44 33 22 A9s A8s A7s A6s A5s A4s A3s A2s KJs KTs QJs QTs JTs T9s 98s 87s KQo ATo") },
  },
  7: {
    early: { raise: words("AA KK QQ JJ TT 99 88 77 66 AKs AQs AJs ATs KQs KJs QJs AKo AQo AJo KQo"), cheap: words("55 44 33 22 A9s A5s KTs QTs JTs T9s 98s ATo KJo") },
    middle: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 AKs AQs AJs ATs A9s KQs KJs KTs QJs JTs AKo AQo AJo ATo KQo KJo"), cheap: words("44 33 22 A8s A7s A6s A5s A4s A3s A2s QTs T9s 98s 87s 76s QJo") },
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s QJs QTs Q9s JTs J9s T9s 98s 87s 76s 65s AKo AQo AJo ATo A9o A8o KQo KJo KTo QJo JTo"), cheap: words("K8s Q8s J8s T8s 97s 54s A7o A6o A5o A4o A3o A2o QTo J9o T9o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 AKs AQs AJs ATs KQs KJs AKo AQo AJo KQo"), cheap: words("55 44 33 22 A9s A8s A7s A6s A5s A4s A3s A2s KTs QJs QTs JTs T9s 98s 87s ATo KJo") },
  },
  6: {
    middle: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 AKs AQs AJs ATs A9s A8s A5s KQs KJs KTs QJs QTs JTs T9s AKo AQo AJo ATo KQo KJo QJo"), cheap: words("33 22 A7s A6s A4s A3s A2s K9s Q9s J9s 98s 87s 76s 65s A9o KTo") },
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s QJs QTs Q9s JTs J9s T9s T8s 98s 87s 76s 65s AKo AQo AJo ATo A9o A8o A7o KQo KJo KTo QJo QTo JTo"), cheap: words("K7s K6s Q8s Q7s J8s J7s 97s 86s 75s 54s A6o A5o A4o A3o A2o J9o T9o K9o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 AKs AQs AJs ATs A9s KQs KJs KTs QJs JTs AKo AQo AJo ATo KQo"), cheap: words("44 33 22 A8s A7s A6s A5s A4s A3s A2s K9s QTs Q9s J9s T9s 98s 87s 76s KJo QJo A9o") },
  },
  5: {
    middle: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 AKs AQs AJs ATs A9s A8s A7s A5s A4s KQs KJs KTs K9s QJs QTs Q9s JTs J9s T9s 98s 87s AKo AQo AJo ATo A9o KQo KJo KTo QJo QTo"), cheap: words("22 A6s A3s A2s K8s Q8s J8s T8s 76s 65s 54s A8o A7o A5o JTo") },
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s QJs QTs Q9s Q8s JTs J9s J8s T9s T8s 98s 97s 87s 76s 65s 54s AKo AQo AJo ATo A9o A8o A7o A6o A5o KQo KJo KTo K9o QJo QTo JTo J9o T9o"), cheap: words("K6s K5s Q7s T7s 86s 75s 64s A4o A3o A2o K8o Q9o T8o 98o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 AKs AQs AJs ATs A9s A8s A5s KQs KJs KTs QJs QTs JTs T9s AKo AQo AJo ATo KQo KJo"), cheap: words("33 22 A7s A6s A4s A3s A2s K9s Q9s J9s T8s 98s 87s 76s 65s QJo A9o KTo") },
  },
  4: {
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s K6s K5s QJs QTs Q9s Q8s JTs J9s J8s T9s T8s T7s 98s 97s 87s 86s 76s 75s 65s 64s 54s AKo AQo AJo ATo A9o A8o A7o A6o A5o A4o KQo KJo KTo K9o QJo QTo Q9o JTo J9o T9o T8o 98o"), cheap: words("K4s K3s K2s Q7s Q6s J7s 96s 85s 74s 53s 43s A3o A2o K8o Q8o J8o 87o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s KQs KJs KTs K9s QJs QTs Q9s JTs J9s T9s 98s 87s 76s AKo AQo AJo ATo A9o KQo KJo KTo QJo"), cheap: words("A3s A2s K8s K7s Q8s J8s T8s 97s 86s 65s 54s A8o A7o A5o QTo JTo K9o") },
  },
  3: {
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s K6s K5s K4s K3s K2s QJs QTs Q9s Q8s Q7s JTs J9s J8s J7s T9s T8s T7s 98s 97s 96s 87s 86s 76s 75s 65s 64s 54s 53s 43s AKo AQo AJo ATo A9o A8o A7o A6o A5o A4o A3o A2o KQo KJo KTo K9o K8o QJo QTo Q9o JTo J9o J8o T9o T8o 98o 97o 87o"), cheap: words("Q6s Q5s Q4s J6s T6s 85s 74s 63s 52s 42s K7o Q8o J7o T7o 76o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s QJs QTs Q9s Q8s JTs J9s J8s T9s T8s 98s 97s 87s 76s 65s 54s AKo AQo AJo ATo A9o A8o A7o A5o KQo KJo KTo QJo QTo JTo"), cheap: words("K6s K5s K4s Q7s J7s T7s 86s 75s 64s 53s A6o A4o A3o K9o K8o Q9o J9o T9o") },
  },
  2: {
    late: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s K6s K5s K4s K3s K2s QJs QTs Q9s Q8s Q7s Q6s Q5s Q4s Q3s Q2s JTs J9s J8s J7s J6s J5s T9s T8s T7s T6s 98s 97s 96s 95s 87s 86s 85s 76s 75s 74s 65s 64s 63s 54s 53s 52s 43s 42s 32s AKo AQo AJo ATo A9o A8o A7o A6o A5o A4o A3o A2o KQo KJo KTo K9o K8o K7o K6o K5o QJo QTo Q9o Q8o Q7o JTo J9o J8o J7o T9o T8o T7o 98o 97o 96o 87o 86o 76o 75o 65o"), cheap: words("J4s J3s J2s T5s T4s 84s 73s 62s K4o K3o K2o Q6o Q5o J6o T6o 85o 64o 54o") },
    blinds: { raise: words("AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s KQs KJs KTs K9s K8s K7s K6s QJs QTs Q9s Q8s Q7s JTs J9s J8s J7s T9s T8s T7s 98s 97s 87s 86s 76s 75s 65s 64s 54s 53s AKo AQo AJo ATo A9o A8o A7o A6o A5o A4o A3o KQo KJo KTo K9o K8o QJo QTo Q9o Q8o JTo J9o J8o T9o T8o 98o 97o 87o"), cheap: words("K5s K4s K3s K2s Q6s Q5s Q4s Q3s Q2s J6s J5s T6s T5s 96s 85s 84s 74s 63s 52s 43s 42s 32s A2o K7o K6o K5o Q7o J7o T7o 76o 86o 65o") },
  },
};

export function handCode(hole: Card[]): string {
  const [a, b] = [...hole].sort((x, y) => rankValue(y.rank) - rankValue(x.rank));
  if (a.rank === b.rank) return `${a.rank}${b.rank}`;
  return `${a.rank}${b.rank}${a.suit === b.suit ? "s" : "o"}`;
}

export function seatGroup(playerCount: number, position: string): SeatGroup {
  const table = TABLE[playerCount] ?? TABLE[9];
  return table.find((seat) => seat.label === position)?.group ?? "middle";
}

function chart(players: number, group: SeatGroup): RangePair {
  for (let n = players; n <= 9; n += 1) {
    const row = RANGES[n]?.[group];
    if (row) return row;
  }
  return RANGES[9][group] ?? { raise: [], cheap: [] };
}

export function rangeTier(hole: Card[], position: string, players: number): RangeTier {
  const code = handCode(hole);
  const row = chart(players, seatGroup(players, position));
  if (row.raise.includes(code)) return "raise";
  if (row.cheap.includes(code)) return "cheap";
  return "fold";
}
