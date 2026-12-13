export type Unit = "cents" | "dollars";

export type Chip = {
  id: string;
  name: string;
  /** The number printed on the clay. */
  label: number;
  rim: string;
  stripe: string;
  ink: string;
  owned: number;
  /** Included in the starting-stack deal. */
  included: boolean;
  /** Hundredths of a gram. Null until he weighs the color. */
  weightCg?: number | null;
};

export type ChipSet = {
  id: string;
  name: string;
  unit: Unit;
  chips: Chip[];
};

/** Dollars: printed 1 = $1. Cents: printed 1 = $0.01, 25 = $0.25, 100 = $1. */
export function valueCents(label: number, unit: Unit): number {
  const n = Math.trunc(label);
  if (n <= 0) return 0;
  return unit === "dollars" ? n * 100 : n;
}

export type ChipStyle = { rim: string; stripe: string; ink: string };

/** Presets in the order shown on the chip screen, left to right. */
export const COLOR_PRESETS: ChipStyle[] = [
  { rim: "#d8323c", stripe: "#ffffff", ink: "#7a1219" },
  { rim: "#e0359b", stripe: "#ffffff", ink: "#8e1560" },
  { rim: "#f3c316", stripe: "#d7332b", ink: "#7a5b00" },
  { rim: "#2d6fe3", stripe: "#ffffff", ink: "#173f8a" },
  { rim: "#0f5a52", stripe: "#86d8cb", ink: "#0b3f39" },
  { rim: "#1c1c1f", stripe: "#e9c94d", ink: "#1c1c1f" },
  { rim: "#f2f2ee", stripe: "#8a9199", ink: "#3a3f45" },
  { rim: "#8b5cf6", stripe: "#ffffff", ink: "#4c1d95" },
];

export function styleFromRim(rim: string): ChipStyle {
  const hit = COLOR_PRESETS.find((p) => p.rim.toLowerCase() === rim.toLowerCase());
  if (hit) return { ...hit };
  const rgb = hexToRgb(rim) ?? { r: 40, g: 80, b: 70 };
  const lum = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
  if (lum > 0.72) return { rim, stripe: "#8a9199", ink: "#3a3f45" };
  if (lum < 0.1) return { rim, stripe: "#e9c94d", ink: rim };
  const ink = rgbToHex(shade(rgb, 0.42));
  const stripe = lum < 0.35 ? rgbToHex(lighten(rgb, 0.55)) : "#ffffff";
  return { rim, stripe, ink };
}

export function sortedChips<T extends { name: string; label: number }>(chips: T[], unit: Unit): T[] {
  return [...chips].sort(
    (a, b) =>
      valueCents(a.label, unit) - valueCents(b.label, unit) ||
      a.label - b.label ||
      a.name.localeCompare(b.name),
  );
}

/** Hugo's clay set. Default unit is cents. Yellow stays in the box. */
export function defaultChipSet(): ChipSet {
  return {
    id: "home-set",
    name: "Home set",
    unit: "cents",
    chips: [
      { id: "white", name: "White", label: 1, rim: "#f2f2ee", stripe: "#8a9199", ink: "#3a3f45", owned: 100, included: true },
      { id: "red", name: "Red", label: 5, rim: "#d8323c", stripe: "#ffffff", ink: "#7a1219", owned: 100, included: true },
      { id: "green", name: "Green", label: 25, rim: "#0f5a52", stripe: "#86d8cb", ink: "#0b3f39", owned: 50, included: true },
      { id: "blue", name: "Blue", label: 50, rim: "#2d6fe3", stripe: "#ffffff", ink: "#173f8a", owned: 50, included: true },
      { id: "black", name: "Black", label: 100, rim: "#1c1c1f", stripe: "#e9c94d", ink: "#1c1c1f", owned: 50, included: true },
      { id: "pink", name: "Pink", label: 500, rim: "#e0359b", stripe: "#ffffff", ink: "#8e1560", owned: 50, included: true },
      { id: "yellow", name: "Yellow", label: 1000, rim: "#f3c316", stripe: "#d7332b", ink: "#7a5b00", owned: 50, included: false },
    ],
  };
}

export const PLAYER_COLORS = [
  "#3b82f6",
  "#e0539a",
  "#f59e0b",
  "#22b573",
  "#8b7cf6",
  "#2d6fe3",
  "#ff6259",
  "#14b8a6",
  "#f3c316",
  "#fb7185",
];

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(rgb: { r: number; g: number; b: number }): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(rgb.r)}${c(rgb.g)}${c(rgb.b)}`;
}

function shade(rgb: { r: number; g: number; b: number }, t: number) {
  return { r: rgb.r * t, g: rgb.g * t, b: rgb.b * t };
}

function lighten(rgb: { r: number; g: number; b: number }, t: number) {
  return {
    r: rgb.r + (255 - rgb.r) * t,
    g: rgb.g + (255 - rgb.g) * t,
    b: rgb.b + (255 - rgb.b) * t,
  };
}
