import type { RosterFamily } from "../types";

/** A family needs a name and at least two different people. */
export function cleanFamily(family: RosterFamily): RosterFamily | null {
  const name = family.name.trim().slice(0, 32) || "Family";
  const seen = new Set<string>();
  const memberNames: string[] = [];
  for (const raw of family.memberNames) {
    const member = raw.trim();
    const key = member.toLowerCase();
    if (!member || seen.has(key)) continue;
    seen.add(key);
    memberNames.push(member);
  }
  if (memberNames.length < 2) return null;
  return { id: family.id, name, memberNames };
}

/** Save a family and take its members off any other family. */
export function upsertFamily(families: RosterFamily[], family: RosterFamily): RosterFamily[] {
  const clean = cleanFamily(family);
  if (!clean) return families.filter((item) => item.id !== family.id);
  const taken = new Set(clean.memberNames.map((name) => name.toLowerCase()));
  const rest = families
    .filter((item) => item.id !== clean.id)
    .map((item) => ({
      ...item,
      memberNames: item.memberNames.filter((name) => !taken.has(name.toLowerCase())),
    }))
    .flatMap((item) => {
      const kept = cleanFamily(item);
      return kept ? [kept] : [];
    });
  const index = families.findIndex((item) => item.id === clean.id);
  if (index < 0) return [...rest, clean];
  const next = rest.slice();
  next.splice(Math.min(index, next.length), 0, clean);
  return next;
}

export function removeFamily(families: RosterFamily[], id: string): RosterFamily[] {
  return families.filter((family) => family.id !== id);
}
