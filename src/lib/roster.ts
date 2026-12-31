import { cleanFamily } from "./families";
import type { RosterFamily, RosterPlayer } from "../types";

/** Keep the first Regular for each trimmed, case-insensitive name. */
export function uniqueRegulars(roster: RosterPlayer[]): RosterPlayer[] {
  return mergeDuplicateRegulars(roster);
}

export function mergeDuplicateRegulars(roster: RosterPlayer[]): RosterPlayer[] {
  const seen = new Set<string>();
  const merged: RosterPlayer[] = [];
  for (const player of roster) {
    const key = player.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...player, name: player.name.trim() });
  }
  return merged;
}

/** Drop a saved Regular. Past games keep their own player names. */
export function forgetRegular(
  roster: RosterPlayer[],
  families: RosterFamily[],
  id: string,
): { roster: RosterPlayer[]; families: RosterFamily[] } {
  const gone = roster.find((player) => player.id === id);
  if (!gone) return { roster, families };
  const key = gone.name.trim().toLowerCase();
  return {
    roster: roster.filter((player) => player.id !== id),
    families: families.flatMap((family) => {
      const memberNames = family.memberNames.filter((name) => name.trim().toLowerCase() !== key);
      const kept = cleanFamily({ ...family, memberNames });
      return kept ? [kept] : [];
    }),
  };
}
