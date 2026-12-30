/** What each reset clears. The confirmation sheet shows this before anything changes. */
export const RESET_COPY = {
  pots: {
    title: "Reset this hand?",
    body: "This clears the players, street bets, the amount already in the pot, folds, and the pot split on this screen. Game chip counts stay as they are.",
    confirmLabel: "Reset hand",
  },
  decisions: {
    title: "Start a new hand?",
    body: "This clears the cards, board, pot, and bets for the current hand, and moves the button.",
    confirmLabel: "New hand",
  },
  stack: {
    title: "Use the suggested stack?",
    body: "This replaces the chip counts you changed with the suggested starting stack.",
    confirmLabel: "Use suggested stack",
  },
  handoff: {
    title: "Use the suggested chips?",
    body: "This replaces the chips you picked with the suggested handoff.",
    confirmLabel: "Use suggested",
  },
  setup: {
    title: "Cancel this new game?",
    body: "This clears the players and settings you entered for the game that hasn't started.",
    confirmLabel: "Cancel game",
  },
  chipSet: {
    title: "Delete this chip set?",
    body: "This removes the chip set and its colors from this phone.",
    confirmLabel: "Delete set",
  },
  chip: {
    title: "Delete this chip?",
    body: "This removes the color from the chip set.",
    confirmLabel: "Delete chip",
  },
} as const;
