import { useMemo, useState } from "react";
import { chipsFromStreet, clearStreetsBefore, contributionLayers, formatPot, POT_STREETS, settlePots, type PotEntrant } from "../lib/pots";
import { useApp } from "../store";
import { ConfirmReset, Nav } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

type Streets = [string, string, string, string];

type Hand = {
  selected: string[];
  streets: Record<string, Streets>;
  startStreet: number;
  streetNote: string;
  startingPot: string;
  folded: Record<string, boolean>;
  order: string[];
  tied: Record<string, boolean>;
  buttonId: string | null;
};

const POT_COLORS = ["#3fd88b", "#f5b83d", "#5b8def", "#e879f9", "#fb923c"];

let memory: Hand | null = null;

function blank(): Hand {
  return { selected: [], streets: {}, startStreet: 0, streetNote: "", startingPot: "", folded: {}, order: [], tied: {}, buttonId: null };
}

export function PotsScreen() {
  const app = useApp();
  const players = app.game.players;
  const [hand, setHand] = useState<Hand>(() => ({ ...blank(), ...(memory ?? {}) }));
  const [confirmReset, setConfirmReset] = useState(false);

  function save(next: Hand) {
    memory = next;
    setHand(next);
  }

  const selected = players.filter((player) => hand.selected.includes(player.id));
  const entrants: PotEntrant[] = selected.map((player) => ({
    id: player.id,
    name: player.name,
    putIn: playerPut(hand, player.id),
    folded: !!hand.folded[player.id],
  }));
  const live = entrants.filter((player) => !player.folded);
  const order = syncOrder(hand.order, live.map((player) => player.id));
  const ranks = rankGroups(order, hand.tied);
  const startStreet = Number.isInteger(hand.startStreet) ? hand.startStreet : 0;
  const startingPot = parseAmount(hand.startingPot);
  const funded = startingPot > 0 || entrants.some((player) => player.putIn > 0);
  const split = useMemo(
    () => (funded && live.length > 0 ? settlePots(entrants, ranks, hand.buttonId, startingPot) : null),
    [funded, entrants, ranks, hand.buttonId, live.length, startingPot],
  );
  const total = entrants.reduce((sum, player) => sum + player.putIn, 0) + startingPot;
  const maxPut = Math.max(1, startingPot, ...entrants.map((player) => player.putIn));

  function toggle(id: string) {
    const on = hand.selected.includes(id);
    const selectedIds = on ? hand.selected.filter((item) => item !== id) : [...hand.selected, id];
    save({
      ...hand,
      selected: selectedIds,
      buttonId: hand.buttonId === id && on ? null : hand.buttonId,
    });
  }

  function move(id: string, dir: -1 | 1) {
    const next = order.slice();
    const at = next.indexOf(id);
    const to = at + dir;
    if (at < 0 || to < 0 || to >= next.length) return;
    [next[at], next[to]] = [next[to], next[at]];
    save({ ...hand, order: next });
  }

  if (players.length < 2) {
    return (
      <>
        <Nav title="Side Pots" />
        <p className="pot-empty">Add at least two players on the Game tab, then come back to split a hand.</p>
      </>
    );
  }

  return (
    <>
      <Nav
        title="Side Pots"
        right={
          <button type="button" className="navbtn" onClick={() => setConfirmReset(true)}>
            Reset
          </button>
        }
      />

      <section className="pot-block">
        <div className="pot-head">
          <span>1 · Who was in the hand?</span>
          <b>
            {selected.length} of {players.length}
          </b>
        </div>
        <div className="pot-pick">
          {players.map((player) => {
            const on = hand.selected.includes(player.id);
            return (
              <button
                key={player.id}
                type="button"
                className={on ? "pot-chip on" : "pot-chip"}
                aria-pressed={on}
                onClick={() => toggle(player.id)}
              >
                <i style={{ background: player.color }}>{initial(player.name)}</i>
                {player.name}
              </button>
            );
          })}
        </div>
      </section>

      {selected.length > 0 && (
        <section className="pot-block">
          <div className="pot-head">
            <span>2 · Chips each put in from here</span>
            <b>Total pot {formatPot(total)}</b>
          </div>
          <div className="pot-head">
            <span>All-ins start on</span>
          </div>
          <div className="seg pot-mode" role="group" aria-label="Street the all-ins start on">
            {POT_STREETS.map((street, index) => (
              <button
                key={street}
                type="button"
                className={startStreet === index ? "on" : ""}
                onClick={() => save(changeStartStreet(hand, index))}
              >
                {street}
              </button>
            ))}
          </div>
          {hand.streetNote && <p className="pot-help">{hand.streetNote}</p>}
          <div className="card pot-start">
            <label>
              <span>Already in the pot</span>
              <input
                className="pot-amt"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label="Chips already in the pot"
                data-testid="starting-pot"
                value={hand.startingPot}
                placeholder="0"
                onChange={(event) => save({ ...hand, startingPot: event.target.value.replace(/[^\d]/g, ""), streetNote: "" })}
              />
            </label>
            <p>Chips already in the middle before {POT_STREETS[startStreet]}. Don't enter those chips again below.</p>
          </div>
          <p className="pot-help">Enter each player's bets from {POT_STREETS[startStreet]} on. The total is the sum of those streets.</p>
          <div className="card pot-list">
            {selected.map((player) => {
              const folded = !!hand.folded[player.id];
              const streets = hand.streets[player.id] ?? emptyStreets();
              const visible = POT_STREETS.slice(startStreet);
              return (
                <div key={player.id} className="pot-street">
                  <div className="pot-row">
                    <i className="pot-av" style={{ background: player.color }}>
                      {initial(player.name)}
                    </i>
                    <b>{player.name}</b>
                    <strong className="pot-sum">{formatPot(playerPut(hand, player.id))}</strong>
                    <div className="pot-inout" role="group" aria-label={`${player.name} in or folded`}>
                      <button type="button" className={!folded ? "on" : ""} onClick={() => save({ ...hand, folded: { ...hand.folded, [player.id]: false } })}>
                        In
                      </button>
                      <button
                        type="button"
                        className={folded ? "fold" : ""}
                        onClick={() => save({ ...hand, folded: { ...hand.folded, [player.id]: true } })}
                      >
                        Folded
                      </button>
                    </div>
                  </div>
                  <div className="pot-streets" style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}>
                    {visible.map((street, offset) => {
                      const index = startStreet + offset;
                      return (
                        <label key={street}>
                          <span>{street}</span>
                          <input
                            className="pot-amt"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            aria-label={`${player.name} ${street}`}
                            value={streets[index]}
                            placeholder="0"
                            onChange={(event) => {
                              const next = streets.slice() as Streets;
                              next[index] = event.target.value.replace(/[^\d]/g, "");
                              save({ ...hand, streets: { ...hand.streets, [player.id]: next }, streetNote: "" });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {live.length > 0 && (
        <section className="pot-block">
          <div className="pot-head">
            <span>3 · Showdown · best hand first</span>
            <b>Move or tie</b>
          </div>
          <div className="card pot-list">
            {order.map((id, index) => {
              const player = selected.find((row) => row.id === id);
              if (!player) return null;
              const tied = index > 0 && !!hand.tied[id];
              const rank = rankNumber(order, hand.tied, index);
              return (
                <div key={id} className="pot-show">
                  <span className="pot-rank">{rank}</span>
                  <i className="pot-av" style={{ background: player.color }}>
                    {initial(player.name)}
                  </i>
                  <div className="pot-who">
                    <b>{player.name}</b>
                    <small>{tied ? "Tied with the hand above" : index === 0 ? "Best hand" : "Worse than the hand above"}</small>
                  </div>
                  {index > 0 && (
                    <button
                      type="button"
                      className={tied ? "pot-tie on" : "pot-tie"}
                      aria-pressed={tied}
                      onClick={() => save({ ...hand, tied: { ...hand.tied, [id]: !tied } })}
                    >
                      = Tied
                    </button>
                  )}
                  <div className="pot-move">
                    <button type="button" aria-label={`Move ${player.name} up`} disabled={index === 0} onClick={() => move(id, -1)}>
                      ↑
                    </button>
                    <button type="button" aria-label={`Move ${player.name} down`} disabled={index === order.length - 1} onClick={() => move(id, 1)}>
                      ↓
                    </button>
                  </div>
                </div>
              );
            })}
            {entrants
              .filter((player) => player.folded)
              .map((player) => {
                const row = selected.find((item) => item.id === player.id);
                return (
                  <div key={player.id} className="pot-show folded">
                    <span className="pot-rank" />
                    <i className="pot-av" style={{ background: row?.color }}>
                      {initial(player.name)}
                    </i>
                    <div className="pot-who">
                      <b>{player.name}</b>
                      <small>Folded · can't win any pot</small>
                    </div>
                    <span className="pot-folded">Folded</span>
                  </div>
                );
              })}
          </div>
          <div className="pot-button">
            <span>Button</span>
            <button type="button" className={hand.buttonId ? "pot-chip" : "pot-chip on"} onClick={() => save({ ...hand, buttonId: null })}>
              Unknown
            </button>
            {selected.map((player) => (
              <button
                key={player.id}
                type="button"
                className={hand.buttonId === player.id ? "pot-chip on" : "pot-chip"}
                onClick={() => save({ ...hand, buttonId: player.id })}
              >
                {player.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {confirmReset && (
        <ConfirmReset
          title={RESET_COPY.pots.title}
          body={RESET_COPY.pots.body}
          confirmLabel={RESET_COPY.pots.confirmLabel}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            save(blank());
            setConfirmReset(false);
          }}
        />
      )}

      {split && (
        <section className="pot-block" data-testid="pot-results">
          <div className="pot-summary">
            <div>
              <span>Total pot</span>
              <b>{formatPot(split.total)}</b>
            </div>
            <div>
              <span>Split into</span>
              <b>
                {split.pots.length} pot{split.pots.length === 1 ? "" : "s"}
              </b>
            </div>
          </div>

          <div className="pot-head">
            <span>The pots</span>
            <b>Green outline = winner</b>
          </div>
          <div className="card pot-list">
            {split.pots.map((pot, index) => (
              <div key={pot.name} className="pot-pot">
                <div className="pot-pot-top">
                  <i style={{ background: POT_COLORS[index % POT_COLORS.length] }} />
                  <b>{pot.name}</b>
                  <span>{winnerLabel(pot.winnerIds, selected)}</span>
                  <strong>{formatPot(pot.amount)}</strong>
                </div>
                <div className="pot-eligible">
                  <em>Can win</em>
                  {pot.eligibleIds.map((id) => {
                    const player = selected.find((row) => row.id === id);
                    const won = pot.winnerIds.includes(id);
                    return (
                      <span key={id} className={won ? "pot-chip on" : "pot-chip"}>
                        <i style={{ background: player?.color }}>{initial(player?.name ?? "")}</i>
                        {player?.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
            {split.returned.map((row) => {
              const player = selected.find((item) => item.id === row.playerId);
              return (
                <div key={row.playerId} className="pot-pot">
                  <div className="pot-pot-top">
                    <i style={{ background: "#8ea59b" }} />
                    <b>Returned</b>
                    <span>{player?.name}</span>
                    <strong>{formatPot(row.amount)}</strong>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pot-head">
            <span>Who gets what</span>
          </div>
          <div className="card pot-list">
            {selected.map((player) => {
              const payout = split.payouts.find((row) => row.playerId === player.id);
              const folded = !!hand.folded[player.id];
              return (
                <div key={player.id} className="pot-get">
                  <i className="pot-av" style={{ background: player.color }}>
                    {initial(player.name)}
                  </i>
                  <div className="pot-who">
                    <b>{player.name}</b>
                    <small>{payoutNote(payout, folded)}</small>
                  </div>
                  <strong className={payout && payout.amount > 0 ? "win" : ""}>{formatPot(payout?.amount ?? 0)}</strong>
                </div>
              );
            })}
          </div>

          <div className="pot-head">
            <span>How the chips stack into pots</span>
            <b>Total {formatPot(split.total)}</b>
          </div>
          <div className="card pot-chart">
            <div className="pot-legend">
              {split.pots.map((pot, index) => (
                <span key={pot.name}>
                  <i style={{ background: POT_COLORS[index % POT_COLORS.length] }} />
                  {pot.name}
                </span>
              ))}
              {split.returned.length > 0 && (
                <span>
                  <i className="back" />
                  Returned
                </span>
              )}
              <span>
                <i className="dead" />
                Folded
              </span>
            </div>
            {startingPot > 0 && (
              <div className="pot-bar-row">
                <i className="pot-av" style={{ background: POT_COLORS[0] }}>
                  P
                </i>
                <b>Already in</b>
                <div className="pot-track">
                  <div
                    className="pot-seg"
                    style={{
                      width: `${(startingPot / maxPut) * 100}%`,
                      background: POT_COLORS[0],
                    }}
                  >
                    {startingPot >= maxPut * 0.12 ? formatPot(startingPot) : ""}
                  </div>
                </div>
                <strong>{formatPot(startingPot)}</strong>
              </div>
            )}
            {selected.map((player) => {
              const amount = playerPut(hand, player.id);
              const folded = !!hand.folded[player.id];
              const layers = contributionLayers(entrants, player.id, startingPot);
              return (
                <div key={player.id} className="pot-bar-row">
                  <i className="pot-av" style={{ background: player.color }}>
                    {initial(player.name)}
                  </i>
                  <b>{player.name}</b>
                  <div className="pot-track">
                    {folded ? (
                      <div className="pot-seg dead" style={{ width: `${(amount / maxPut) * 100}%` }}>
                        {amount > 0 ? "folded" : ""}
                      </div>
                    ) : (
                      layers.map((layer, layerIndex) => (
                        <div
                          key={layerIndex}
                          className={layer.potIndex < 0 ? "pot-seg back" : "pot-seg"}
                          style={{
                            width: `${(layer.amount / maxPut) * 100}%`,
                            background: layer.potIndex < 0 ? undefined : POT_COLORS[layer.potIndex % POT_COLORS.length],
                          }}
                        >
                          {layer.amount >= maxPut * 0.12 ? formatPot(layer.amount) : ""}
                        </div>
                      ))
                    )}
                  </div>
                  <strong>{formatPot(amount)}</strong>
                </div>
              );
            })}
          </div>

          <p className="pot-note">
            {split.oddChip === "button"
              ? "Odd chip in a split goes to the tied player nearest left of the button. "
              : split.oddChip === "seat"
                ? "Button position is unknown, so an odd chip goes to the first tied player in seat order. "
                : "Odd chip in a split goes to the tied player nearest left of the button. "}
            Game chip counts aren't changed.
          </p>
        </section>
      )}
    </>
  );
}

function parseAmount(value: string | undefined): number {
  const n = Number(value ?? "");
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

function emptyStreets(): Streets {
  return ["", "", "", ""];
}

function playerPut(hand: Hand, id: string): number {
  return chipsFromStreet((hand.streets[id] ?? emptyStreets()).map(parseAmount), hand.startStreet ?? 0);
}

function changeStartStreet(hand: Hand, startStreet: number): Hand {
  const streets: Record<string, Streets> = {};
  let cleared = false;
  for (const [id, row] of Object.entries(hand.streets)) {
    const next = clearStreetsBefore(row, startStreet) as Streets;
    if (next.some((amount, index) => amount !== row[index])) cleared = true;
    streets[id] = next;
  }
  const street = POT_STREETS[startStreet] ?? "Preflop";
  return {
    ...hand,
    startStreet,
    streets,
    streetNote: cleared ? `Bets before ${street} were cleared so they aren't counted twice. Put those chips in Already in the pot if they belong there.` : "",
  };
}

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

function syncOrder(order: string[], live: string[]): string[] {
  const kept = order.filter((id) => live.includes(id));
  for (const id of live) if (!kept.includes(id)) kept.push(id);
  return kept;
}

function rankGroups(order: string[], tied: Record<string, boolean>): string[][] {
  const groups: string[][] = [];
  order.forEach((id, index) => {
    if (index > 0 && tied[id] && groups.length > 0) groups[groups.length - 1].push(id);
    else groups.push([id]);
  });
  return groups;
}

function rankNumber(order: string[], tied: Record<string, boolean>, index: number): number {
  let rank = 1;
  for (let i = 1; i <= index; i += 1) if (!tied[order[i]]) rank += 1;
  return rank;
}

function winnerLabel(ids: string[], players: { id: string; name: string }[]): string {
  const names = ids.map((id) => players.find((player) => player.id === id)?.name ?? id);
  if (names.length === 0) return "No winner";
  if (names.length === 1) return `Won by ${names[0]}`;
  if (names.length === 2) return `Split ${names[0]} / ${names[1]}`;
  return `Split ${names.length} ways`;
}

function payoutNote(
  payout: { amount: number; returned: number; parts: { pot: string; amount: number }[] } | undefined,
  folded: boolean,
): string {
  if (folded && (!payout || payout.returned === 0)) return "Folded";
  if (!payout || payout.amount === 0) return "Lost at showdown";
  const bits = payout.parts.map((part) => `${part.pot} ${formatPot(part.amount)}`);
  if (payout.returned > 0) bits.push(`Returned ${formatPot(payout.returned)}`);
  return bits.join(" + ") || "Lost at showdown";
}
