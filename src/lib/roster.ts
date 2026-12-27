import { cleanFamily } from "./families";
import type { RosterFamily, RosterPlayer } from "../types";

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
