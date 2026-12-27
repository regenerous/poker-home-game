import { useEffect, useMemo, useRef, useState } from "react";
import {
  cardKey,
  formatHand,
  parseHand,
  RANKS,
  SUIT_SYMBOL,
  SUITS,
  type Card,
  type Rank,
  type Suit,
} from "../lib/poker/cards";
import { canLowerBlinds, formatChips, loadBlinds, openingMoney, saveBlinds, stepBlinds } from "../lib/poker/blinds";
import { decide, NEXT_STREET, potAfterCall, STREET_BOARD, type Street } from "../lib/poker/decide";
import { activeCount, nextButton, seatPositions } from "../lib/poker/seats";
import { useApp } from "../store";
import { ConfirmReset, Nav, StepButton } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

type Slot = { zone: "hole" | "board"; index: number };
type Entry = "tap" | "type";
type SeatMode = "fold" | "button";

type Session = {
  count: number;
  button: number;
  folded: boolean[];
  street: Street;
  hole: (Card | null)[];
  board: (Card | null)[];
  text: string;
  entry: Entry;
  seatMode: SeatMode;
  sbCents: number;
  bbCents: number;
  /** Still the dealt pot. Editing pot or to-call turns this off. */
  opening: boolean;
  potCents: number;
  toCallCents: number;
  slot: Slot;
  rank: Rank | null;
  textError: string | null;
};

const STREETS: { id: Street; label: string }[] = [
  { id: "preflop", label: "Pre Flop" },
  { id: "flop", label: "Flop" },
  { id: "turn", label: "Turn" },
  { id: "river", label: "River" },
];

const FRACTIONS = [
  { id: "check", label: "Check", frac: 0 },
  { id: "1/3", label: "⅓", frac: 1 / 3 },
  { id: "1/2", label: "½", frac: 1 / 2 },
  { id: "3/4", label: "¾", frac: 3 / 4 },
  { id: "pot", label: "Pot", frac: 1 },
  { id: "2x", label: "2×", frac: 2 },
];

let memory: Session | null = null;

function fresh(count: number, button: number, sbCents: number, bbCents: number): Session {
  const seat = ((button % count) + count) % count;
  const position = seatPositions(count, seat)[0];
  const money = openingMoney(sbCents, bbCents, position);
  return {
    count,
    button: seat,
    folded: Array.from({ length: count }, () => false),
    street: "preflop",
    hole: [null, null],
    board: [null, null, null, null, null],
    text: "",
    entry: "tap",
    seatMode: "fold",
    sbCents,
    bbCents,
    opening: true,
    potCents: money.pot,
    toCallCents: money.toCall,
    slot: { zone: "hole", index: 0 },
    rank: null,
    textError: null,
  };
}

function withSeed(session: Session): Session {
  if (!session.opening) return session;
  const position = seatPositions(session.count, session.button)[0];
  const money = openingMoney(session.sbCents, session.bbCents, position);
  return { ...session, potCents: money.pot, toCallCents: money.toCall };
}

function defaultCount(players: number): number {
  return players >= 2 && players <= 9 ? players : 6;
}

export function DecisionsScreen() {
  const app = useApp();
  const [session, setSession] = useState<Session>(() => {
    if (memory) return memory;
    const blinds = loadBlinds({ sb: app.game.sbCents, bb: app.game.bbCents });
    return fresh(defaultCount(app.game.players.length), 0, blinds.sb, blinds.bb);
  });
  memory = session;
  const [confirmReset, setConfirmReset] = useState(false);

  const positions = seatPositions(session.count, session.button);
  const inHand = activeCount(session.folded.map((out, index) => (index === 0 ? false : out)));
  const names = seatNames(app.game.players.map((player) => player.name), app.settings.hostName, session.count, positions);
  const hole = session.hole.filter((card): card is Card => !!card);
  const board = session.board.slice(0, STREET_BOARD[session.street]).filter((card): card is Card => !!card);
  const decision = useMemo(
    () =>
      decide({
        street: session.street,
        hole,
        board,
        potCents: session.potCents,
        toCallCents: session.toCallCents,
        position: positions[0],
        activePlayers: inHand,
        bbCents: session.bbCents,
      }),
    [session.street, session.potCents, session.toCallCents, session.hole, session.board, positions[0], inHand, session.bbCents],
  );

  function patch(next: Session) {
    memory = next;
    setSession(next);
  }

  function setCount(count: number) {
    patch(
      withSeed({
        ...session,
        count,
        button: session.button % count,
        folded: Array.from({ length: count }, (_, index) => (index === 0 ? false : (session.folded[index] ?? false))),
      }),
    );
  }

  function setBlinds(sbCents: number, bbCents: number) {
    saveBlinds(sbCents, bbCents);
    patch(withSeed({ ...session, sbCents, bbCents }));
  }

  function tapSeat(index: number) {
    if (session.seatMode === "button") {
      patch(withSeed({ ...session, button: index }));
      return;
    }
    if (index === 0) return;
    const folded = session.folded.slice();
    folded[index] = !folded[index];
    patch({ ...session, folded });
  }

  function selectSlot(slot: Slot) {
    const current = cardAt(session, slot);
    if (session.slot.zone === slot.zone && session.slot.index === slot.index && current) {
      patch(writeCard(session, slot, null));
      return;
    }
    patch({ ...session, slot, rank: null, entry: "tap" });
  }

  function pickRank(rank: Rank) {
    patch({ ...session, rank, entry: "tap" });
  }

  function pickSuit(suit: Suit) {
    if (!session.rank) return;
    const card = { rank: session.rank, suit };
    if (taken(session, card, session.slot)) return;
    const next = writeCard({ ...session, rank: null }, session.slot, card);
    const follow = nextEmpty(next);
    patch(follow ? { ...next, slot: follow } : next);
  }

  function clearSlot() {
    const cleared = writeCard(session, session.slot, null);
    patch({ ...cleared, rank: null, slot: previousSlot(session) });
  }

  function onText(text: string) {
    const parsed = parseHand(text);
    if (!parsed.ok) {
      patch({ ...session, text, textError: parsed.error, entry: "type" });
      return;
    }
    patch({
      ...session,
      entry: "type",
      text,
      textError: null,
      hole: [parsed.hole[0] ?? null, parsed.hole[1] ?? null],
      board: [0, 1, 2, 3, 4].map((index) => parsed.board[index] ?? null),
    });
  }

  function continueHand() {
    const next = NEXT_STREET[session.street];
    if (!next) {
      patch(fresh(session.count, nextButton(session.button, session.count), session.sbCents, session.bbCents));
      return;
    }
    patch({
      ...session,
      street: next,
      opening: false,
      potCents: potAfterCall(session.potCents, session.toCallCents),
      toCallCents: 0,
      rank: null,
      slot: { zone: "board", index: STREET_BOARD[session.street] },
    });
  }

  function newHand() {
    patch(fresh(session.count, nextButton(session.button, session.count), session.sbCents, session.bbCents));
  }

  const boardSlots = STREET_BOARD[session.street];
  const shorthandRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const field = shorthandRef.current;
    if (!field || session.entry !== "tap") return;
    field.scrollLeft = field.scrollWidth;
  }, [session.text, session.entry]);
  const parsedOk = session.entry === "type" ? !session.textError && session.text.trim().length > 0 : hole.length > 0;
  const continueLabel = session.street === "preflop" ? "Continue to Flop" : session.street === "flop" ? "Continue to Turn" : session.street === "turn" ? "Continue to River" : "Finish Hand";
  const chip = activeFraction(session.potCents, session.toCallCents);
  const blindStep = Math.max(1, session.bbCents);

  return (
    <>
      <Nav
        title="Decisions"
        right={
          <button type="button" className="navbtn" onClick={() => setConfirmReset(true)}>
            New hand
          </button>
        }
      />

      <div className="seg dec-streets" role="tablist" aria-label="Street">
        {STREETS.map((street) => (
          <button key={street.id} type="button" className={session.street === street.id ? "on" : ""} onClick={() => patch({ ...session, street: street.id, rank: null })}>
            {street.label}
          </button>
        ))}
      </div>

      <div className="dec-tools">
        <div className="dec-count">
          <button type="button" aria-label="Fewer players" disabled={session.count <= 2} onClick={() => setCount(session.count - 1)}>
            −
          </button>
          <span>{session.count} players</span>
          <button type="button" aria-label="More players" disabled={session.count >= 9} onClick={() => setCount(session.count + 1)}>
            +
          </button>
        </div>
        <div className="dec-blinds">
          <button type="button" aria-label="Lower blinds" disabled={!canLowerBlinds(session.bbCents)} onClick={() => {
            const next = stepBlinds(session.sbCents, session.bbCents, -1);
            setBlinds(next.sb, next.bb);
          }}>
            −
          </button>
          <ChipField value={session.sbCents} label="Small blind" onChange={(sbCents) => setBlinds(sbCents, session.bbCents)} />
          <span aria-hidden>/</span>
          <ChipField value={session.bbCents} label="Big blind" onChange={(bbCents) => setBlinds(session.sbCents, bbCents)} />
          <button type="button" aria-label="Raise blinds" onClick={() => {
            const next = stepBlinds(session.sbCents, session.bbCents, 1);
            setBlinds(next.sb, next.bb);
          }}>
            +
          </button>
        </div>
      </div>
      <div className="seg sm dec-mode" role="group" aria-label="Seat tap">
        <button type="button" className={session.seatMode === "fold" ? "on" : ""} onClick={() => patch({ ...session, seatMode: "fold" })}>
          Fold
        </button>
        <button type="button" className={session.seatMode === "button" ? "on" : ""} onClick={() => patch({ ...session, seatMode: "button" })}>
          Button
        </button>
      </div>
      <p className="dec-hint">{session.seatMode === "fold" ? "Tap a seat to fold it." : "Tap a seat to move D."}</p>

      <div className="dec-table" data-testid="dec-table">
        <div className="dec-felt" aria-hidden>
          <div className="dec-center">
            <b>{session.potCents > 0 ? `Pot ${formatChips(session.potCents)}` : "Pot"}</b>
            <span>{session.toCallCents > 0 ? `To call ${formatChips(session.toCallCents)}` : "No bet"}</span>
            <span>
              {inHand} in hand
            </span>
          </div>
        </div>
        {names.map((seat, index) => {
          const above = seatPoint(index, session.count).y < 46;
          const folded = index !== 0 && session.folded[index];
          const point = seatPoint(index, session.count);
          return (
            <button
              key={index}
              type="button"
              className={["dec-seat", index === 0 ? "hero" : "", folded ? "out" : "", above ? "above" : "below"].filter(Boolean).join(" ")}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              aria-label={index === 0 ? `${positions[index]}${session.button === index ? ", dealer" : ""}` : `${seat.name || "Seat"} ${positions[index]}${folded ? ", folded" : ""}${session.button === index ? ", dealer" : ""}`}
              onClick={() => tapSeat(index)}
            >
              {index !== 0 && above && <em>{positions[index]}</em>}
              {index !== 0 && above && seat.name && <span className="dec-name">{seat.name}</span>}
              <i className="dec-av">
                {index === 0 ? "" : seat.initial}
                {session.button === index && <b>D</b>}
              </i>
              {index !== 0 && !above && seat.name && <span className="dec-name">{seat.name}</span>}
              {index !== 0 && !above && <em>{positions[index]}</em>}
              {index === 0 && <em>{positions[index]}</em>}
            </button>
          );
        })}
      </div>

      <div className="card dec-cards">
        <div className="dec-slots">
          <div className={boardSlots > 0 ? "dec-group hand has-board" : "dec-group hand"} style={boardSlots > 0 ? { flexGrow: 2 } : undefined}>
            <div className="kicker">Your hand</div>
            <div className="dec-row">
              {[0, 1].map((index) => (
                <PlayingCard
                  key={index}
                  card={session.hole[index]}
                  active={session.entry === "tap" && session.slot.zone === "hole" && session.slot.index === index}
                  label={session.hole[index] ? `Your card ${cardKey(session.hole[index])}` : `Your card ${index + 1}, empty`}
                  onClick={() => selectSlot({ zone: "hole", index })}
                />
              ))}
            </div>
          </div>
          {boardSlots > 0 && <div className="dec-split" aria-hidden="true" />}
          {boardSlots > 0 && (
            <div className="dec-group board" style={{ flexGrow: boardSlots }}>
              <div className="kicker">Board · {STREETS.find((street) => street.id === session.street)?.label}</div>
              <div className="dec-row">
                {Array.from({ length: boardSlots }, (_, index) => (
                  <PlayingCard
                    key={index}
                    card={session.board[index]}
                    active={session.entry === "tap" && session.slot.zone === "board" && session.slot.index === index}
                    label={session.board[index] ? `Board card ${cardKey(session.board[index])}` : `Board card ${index + 1}, empty`}
                    onClick={() => selectSlot({ zone: "board", index })}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="dec-type">
          <input
            ref={shorthandRef}
            className="dec-text"
            aria-label="Card shorthand"
            value={session.text}
            readOnly={session.entry === "tap"}
            placeholder="As 9s | Qs 7s 2c"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => onText(event.target.value)}
            onFocus={() => {
              if (session.entry === "tap") patch({ ...session, entry: "type" });
            }}
          />
          <div className="dec-type-meta">
            <span className={parsedOk ? "dec-ok" : "dec-bad"}>{session.textError ?? (parsedOk ? "✓ parsed" : "")}</span>
            <div className="seg sm dec-entry">
              <button type="button" className={session.entry === "tap" ? "on" : ""} onClick={() => patch({ ...syncText(session), entry: "tap" })}>
                Tap
              </button>
              <button type="button" className={session.entry === "type" ? "on" : ""} onClick={() => patch({ ...syncText(session), entry: "type" })}>
                Type
              </button>
            </div>
          </div>
        </div>

        {session.entry === "tap" && (
          <div className="dec-pad">
            <div className="dec-keys">
              {RANKS.map((rank) => (
                <button key={rank} type="button" className={session.rank === rank ? "dec-key on" : "dec-key"} onClick={() => pickRank(rank)}>
                  {rank === "T" ? "10" : rank}
                </button>
              ))}
            </div>
            <div className="dec-suits">
              {SUITS.map((suit) => (
                <button key={suit} type="button" className={`dec-suit suit-${suit}`} disabled={!session.rank} onClick={() => pickSuit(suit)}>
                  {SUIT_SYMBOL[suit]}
                </button>
              ))}
              <button type="button" className="dec-suit" aria-label="Clear card" onClick={clearSlot}>
                Del
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card dec-bets">
        <div className="dec-bet-grid">
          <div>
            <div className="kicker">Pot before bet</div>
            <div className="dec-step">
              <StepButton sign="−" label="Lower pot" disabled={session.potCents <= 0} onClick={() => patch({ ...session, opening: false, potCents: Math.max(0, session.potCents - blindStep) })} />
              <ChipField className="dec-amt" value={session.potCents} label="Pot before bet" onChange={(potCents) => patch({ ...session, opening: false, potCents })} />
              <StepButton sign="+" tone="plus" label="Raise pot" onClick={() => patch({ ...session, opening: false, potCents: session.potCents + blindStep })} />
            </div>
          </div>
          <div>
            <div className="kicker">To call</div>
            <div className="dec-step">
              <StepButton sign="−" label="Lower to call" disabled={session.toCallCents <= 0} onClick={() => patch({ ...session, opening: false, toCallCents: Math.max(0, session.toCallCents - blindStep) })} />
              <ChipField className="dec-amt" value={session.toCallCents} label="To call" onChange={(toCallCents) => patch({ ...session, opening: false, toCallCents })} />
              <StepButton sign="+" tone="plus" label="Raise to call" onClick={() => patch({ ...session, opening: false, toCallCents: session.toCallCents + blindStep })} />
            </div>
          </div>
        </div>
        <div className="dec-frac" role="group" aria-label="Bet size">
          {FRACTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={chip === item.id ? "on" : ""}
              onClick={() => patch({ ...session, opening: false, toCallCents: Math.round(session.potCents * item.frac) })}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={decision.ready && decision.action === "FOLD" ? "dec-result fold" : "dec-result"} data-testid="dec-result">
        {!decision.ready ? (
          <p className="dec-wait">{decision.prompt}</p>
        ) : (
          <>
            <div className="dec-result-top">
              <h2>{decision.title}</h2>
              <span>
                {labelStreet(session.street)} · {inHand === 2 ? "heads-up" : `${inHand}-way`}
              </span>
            </div>
            <Meter label="Your win" value={decision.equity} tone="good" />
            {decision.hit > 0 && <Meter label="Draw hits" value={decision.hit} tone="good" />}
            {decision.needed > 0 && <Meter label="Needed to call" value={decision.needed} tone="need" />}
            <p>{decision.detail}</p>
          </>
        )}
      </div>

      <div className="dec-actions">
        <button type="button" className="btn sec2" onClick={() => setConfirmReset(true)}>
          Fold
        </button>
        <button
          type="button"
          className="btn"
          data-testid="dec-continue"
          onClick={() => (session.street === "river" ? setConfirmReset(true) : continueHand())}
        >
          {continueLabel} →
        </button>
      </div>
      {confirmReset && (
        <ConfirmReset
          title={RESET_COPY.decisions.title}
          body={RESET_COPY.decisions.body}
          confirmLabel={RESET_COPY.decisions.confirmLabel}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            newHand();
            setConfirmReset(false);
          }}
        />
      )}
    </>
  );
}

function PlayingCard({ card, active, label, onClick }: { card: Card | null; active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={["dec-face", card ? `suit-${card.suit}` : "empty", active ? "on" : ""].filter(Boolean).join(" ")} aria-label={label} onClick={onClick}>
      {card && (
        <>
          <b>{card.rank === "T" ? "10" : card.rank}</b>
          <i>{SUIT_SYMBOL[card.suit]}</i>
        </>
      )}
    </button>
  );
}

function Meter({ label, value, tone }: { label: string; value: number; tone: "good" | "need" }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="dec-meter">
      <span>{label}</span>
      <div>
        <i className={tone} style={{ width: `${pct}%` }} />
      </div>
      <b>{pct}%</b>
    </div>
  );
}

function ChipField({
  value,
  label,
  onChange,
  className,
}: {
  value: number;
  label: string;
  onChange: (next: number) => void;
  className?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={label}
      className={className ? `dec-chip ${className}` : "dec-chip"}
      value={text ?? formatChips(value)}
      spellCheck={false}
      autoCorrect="off"
      autoCapitalize="off"
      onFocus={(event) => {
        setText(formatChips(value));
        event.currentTarget.select();
      }}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "");
        setText(digits);
        if (!digits) {
          onChange(0);
          return;
        }
        const next = Number(digits);
        if (Number.isInteger(next) && next <= 1_000_000) onChange(next);
      }}
      onBlur={() => setText(null)}
    />
  );
}

function labelStreet(street: Street): string {
  if (street === "preflop") return "Preflop";
  if (street === "flop") return "Flop";
  if (street === "turn") return "Turn";
  return "River";
}

function seatPoint(index: number, count: number): { x: number; y: number } {
  const theta = Math.PI / 2 + (index * 2 * Math.PI) / count;
  return { x: 50 + Math.cos(theta) * 40, y: 48 + Math.sin(theta) * 36 };
}

function seatNames(players: string[], host: string, count: number, positions: string[]): { name: string; initial: string }[] {
  const hostKey = host.trim().toLowerCase();
  const heroAt = players.findIndex((name) => name.trim().toLowerCase() === hostKey);
  const ordered = heroAt >= 0 ? [players[heroAt], ...players.filter((_, index) => index !== heroAt)] : players.slice();
  return Array.from({ length: count }, (_, index) => {
    const raw = (ordered[index] ?? "").trim();
    const name = index === 0 || raw.toLowerCase() === "you" ? "" : raw;
    const initial = name ? name.charAt(0).toUpperCase() : positions[index].charAt(0);
    return { name, initial: index === 0 ? "" : initial };
  });
}

function cardAt(session: Session, slot: Slot): Card | null {
  return slot.zone === "hole" ? session.hole[slot.index] : session.board[slot.index];
}

function taken(session: Session, card: Card, slot: Slot): boolean {
  const key = cardKey(card);
  return [...session.hole, ...session.board].some((other, index) => {
    if (!other || cardKey(other) !== key) return false;
    if (slot.zone === "hole" && index === slot.index) return false;
    if (slot.zone === "board" && index === session.hole.length + slot.index) return false;
    return true;
  });
}

function writeCard(session: Session, slot: Slot, card: Card | null): Session {
  const hole = session.hole.slice();
  const board = session.board.slice();
  if (slot.zone === "hole") hole[slot.index] = card;
  else board[slot.index] = card;
  return syncText({ ...session, hole, board });
}

function syncText(session: Session): Session {
  const hole = session.hole.filter((card): card is Card => !!card);
  const board = session.board.filter((card): card is Card => !!card);
  return { ...session, text: formatHand(hole, board), textError: null };
}

function nextEmpty(session: Session): Slot | null {
  if (!session.hole[0]) return { zone: "hole", index: 0 };
  if (!session.hole[1]) return { zone: "hole", index: 1 };
  const limit = STREET_BOARD[session.street];
  for (let index = 0; index < limit; index += 1) {
    if (!session.board[index]) return { zone: "board", index };
  }
  return null;
}

function previousSlot(session: Session): Slot {
  const order = slotsFor(session.street);
  const at = order.findIndex((slot) => slot.zone === session.slot.zone && slot.index === session.slot.index);
  return order[Math.max(0, at - 1)] ?? { zone: "hole", index: 0 };
}

function slotsFor(street: Street): Slot[] {
  return [
    { zone: "hole", index: 0 },
    { zone: "hole", index: 1 },
    ...Array.from({ length: STREET_BOARD[street] }, (_, index) => ({ zone: "board" as const, index })),
  ];
}

function activeFraction(pot: number, toCall: number): string | null {
  if (toCall === 0) return "check";
  if (pot <= 0) return null;
  for (const item of FRACTIONS) {
    if (item.id === "check") continue;
    if (Math.abs(toCall - Math.round(pot * item.frac)) <= 1) return item.id;
  }
  return null;
}
