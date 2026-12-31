import type { Chip, ChipSet, Unit } from "./lib/chips";

export type { Chip, ChipSet, Unit };

export type Tab = "game" | "chips" | "standings" | "pots" | "decisions";
export type Step = "setup" | "stacks" | "live" | "count" | "settle";

export type RosterPlayer = {
  id: string;
  name: string;
  color: string;
  paidCash: boolean;
};

/** A household remembered on the roster, matched by name from game to game. */
export type RosterFamily = {
  id: string;
  name: string;
  memberNames: string[];
};

/** The grouping used for one game. Member ids are that game's player ids. */
export type GameFamily = {
  id: string;
  name: string;
  memberIds: string[];
};

export type GamePlayer = {
  id: string;
  name: string;
  color: string;
  paidCash: boolean;
  /** How many buy-ins this player has taken. 0 until the game starts, then at least 1. */
  buyIns: number;
  /** Money this player put in to sit down, when it is not buyIns × the game buy-in. */
  stakeCents?: number | null;
  countMode: "chips" | "total" | "weight";
  chipCounts: Record<string, number>;
  /** Pile weight per color, in hundredths of a gram. */
  chipWeights: Record<string, number>;
  totalCents: number;
  confirmed: boolean;
  /** When they sat down after the game had started. Absent for the opening table. */
  joinedAt?: string | null;
  /** Chips actually handed to a late joiner. Absent means they got the opening stack. */
  openingChips?: Record<string, number> | null;
  /** Set when they leave before the final count. Their stack is then locked. */
  cashedOutAt?: string | null;
};

export type SnapChip = {
  id: string;
  name: string;
  label: number;
  rim: string;
  stripe: string;
  ink: string;
  valueCents: number;
  owned: number;
  included: boolean;
  weightCg?: number | null;
};

export type Game = {
  id: string;
  step: Step;
  buyInCents: number;
  sbCents: number;
  bbCents: number;
  players: GamePlayer[];
  /** Per-player starting stack. Null until the stacks step computes one. */
  stack: Record<string, number> | null;
  /** Fingerprint of the inputs that produced `stack`. Manual edits keep the key. */
  stackKey: string | null;
  /** Frozen when the game starts so later chip-set edits don't rewrite the night. */
  chips: SnapChip[] | null;
  /** Extra stacks bought after the opening buy-in, most recent last. */
  rebuys: Rebuy[];
  /** Payment id → marked paid while settling. */
  paid: Record<string, boolean>;
  countingId: string | null;
  /** When Start Game was tapped. */
  startedAt?: string | null;
  /** When the cards stopped, at End Game. */
  endedAt?: string | null;
  /** Colors added during the count that were not in the starting stack. Kept for every player tonight. */
  extraColorIds?: string[];
  /** Undefined until settle suggests a grouping. An empty list means they settle individually. */
  families?: GameFamily[];
  /** False for a play-money night. Missing means real money. */
  realMoney?: boolean;
};

export type SavedGame = {
  id: string;
  savedAt: string;
  buyInCents: number;
  sbCents: number;
  bbCents: number;
  players: {
    id: string;
    name: string;
    color: string;
    paidCash: boolean;
    buyInCents: number;
    finalCents: number;
    /** Full stacks, including rebuys that match the buy-in. */
    buyIns?: number;
    joinedLate?: boolean;
    cashedOutAt?: string | null;
  }[];
  startedAt?: string | null;
  endedAt?: string | null;
  families?: GameFamily[];
  /** False for a play-money night. Missing means real money. */
  realMoney?: boolean;
  /** True when the night was typed in on Standings instead of tracked live. */
  manual?: boolean;
};

export type Rebuy = {
  playerId: string;
  cents: number;
  /** Chips actually handed over for this rebuy. */
  chips: Record<string, number>;
};

export type Settings = {
  hostName: string;
  /** Missing means tap sounds are on. */
  tapSounds?: boolean;
};

export type DB = {
  version: 1;
  settings: Settings;
  roster: RosterPlayer[];
  rosterFamilies: RosterFamily[];
  sets: ChipSet[];
  activeSetId: string;
  game: Game;
  history: SavedGame[];
};
