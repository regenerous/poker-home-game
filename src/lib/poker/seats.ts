/** Clockwise from the button. Heads-up is the button (who posts the small blind) and the big blind. */
/** Seats between the big blind and the button, matching the lesson charts. */
const MIDS: Record<number, string[]> = {
  0: [],
  1: ["CO"],
  2: ["HJ", "CO"],
  3: ["LJ", "HJ", "CO"],
  4: ["UTG", "LJ", "HJ", "CO"],
  5: ["UTG", "UTG+1", "LJ", "HJ", "CO"],
  6: ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO"],
};

export function positionOrder(playerCount: number): string[] {
  if (playerCount < 2 || playerCount > 9) throw new Error("Hold'em seats are 2 to 9.");
  if (playerCount === 2) return ["BTN/SB", "BB"];
  return ["BTN", "SB", "BB", ...MIDS[playerCount - 3]];
}

/** Position of every seat. Seat indexes increase clockwise, and `buttonSeat` holds D. */
export function seatPositions(playerCount: number, buttonSeat: number): string[] {
  const order = positionOrder(playerCount);
  const button = ((buttonSeat % playerCount) + playerCount) % playerCount;
  return Array.from({ length: playerCount }, (_, seat) => order[(seat - button + playerCount) % playerCount]);
}

export function nextButton(buttonSeat: number, playerCount: number): number {
  if (playerCount < 2) return 0;
  return (buttonSeat + 1) % playerCount;
}

export function activeCount(folded: boolean[]): number {
  return folded.filter((out) => !out).length;
}
