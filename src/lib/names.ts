/** First character upper case. The rest of the name stays as typed. */
export function capitalizeName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const chars = [...trimmed];
  chars[0] = chars[0].toLocaleUpperCase();
  return chars.join("");
}
