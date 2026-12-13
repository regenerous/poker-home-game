import { useState } from "react";
import { cashedOutCents, cashCollectedCents, isCashedOut, planRebuy, playerInCents, potCents, tableTargetCents } from "../lib/game";
import { buyInBigBlinds, formatMoney, smallBlindOfBigBlind } from "../lib/money";
import { cancelGame, endGame, rebuy, undoCashOut, undoRebuy, useApp } from "../store";
import { Avatar, MoneyField, Nav, Sheet, Stepper } from "../ui";
import { CashOutSheet, JoinSheet, cashedLabel } from "./TableActions";

export function LiveScreen() {
  const app = useApp();
  const { game } = app;
  const chips = game.chips ?? [];
  const pot = potCents(game);
  const cash = cashCollectedCents(game);
  const owed = pot - cash;
  const rebuyCount = game.rebuys.length;
  const cashPct = pot > 0 ? Math.round((cash / pot) * 100) : 0;
  const [pending, setPending] = useState<string | null>(null);
  const [amount, setAmount] = useState(game.buyInCents);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const walked = cashedOutCents(game, chips);
  const onTable = tableTargetCents(game, chips);
  const player = game.players.find((p) => p.id === pending);
  const plan = player ? planRebuy(amount, game, chips) : null;

  return (
    <>
      <Nav
        title="Live Game"
        right={
          <div className="navbtn sub">
            Blinds {formatMoney(game.sbCents)}/{formatMoney(game.bbCents)}
          </div>
        }
      />
      <Stepper step={3} />
      {buyInBigBlinds(game.buyInCents, game.bbCents) && (
        <p className="bb-note" style={{ margin: "0 2px 10px" }}>
          {formatMoney(game.buyInCents)} buy-in {buyInBigBlinds(game.buyInCents, game.bbCents)}
          <br />
          {smallBlindOfBigBlind(game.sbCents, game.bbCents)}
        </p>
      )}
      <div className="card hero">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="kicker">Money in play</div>
            <div className="money hero-amt" data-testid="pot">
              {formatMoney(pot)}
            </div>
          </div>
          <div style={{ textAlign: "right", paddingTop: 2 }}>
            <div className="t2" style={{ fontSize: 12 }}>
              {game.players.length} buy-in{game.players.length === 1 ? "" : "s"}
            </div>
            <div className="t2" style={{ fontSize: 12 }}>
              {rebuyCount} rebuy{rebuyCount === 1 ? "" : "s"}
            </div>
            {walked > 0 && (
              <div className="t2" style={{ fontSize: 12 }}>
                On table {formatMoney(onTable)}
              </div>
            )}
          </div>
        </div>
        <div className="split">
          <div style={{ width: `${cashPct}%`, background: "var(--acc)" }} />
          <div style={{ flex: 1, background: "var(--amber)" }} />
        </div>
        <div className="legend">
          <span>
            <i className="dot" style={{ background: "var(--acc)" }} />
            Cash in bank <b className="money">{formatMoney(cash)}</b>
          </span>
          <span>
            <i className="dot" style={{ background: "var(--amber)" }} />
            Owed, no cash <b className="money">{formatMoney(owed)}</b>
          </span>
        </div>
      </div>

      <div className="sec">
        <span>Players</span>
        <button type="button" className="linkish acc" data-testid="add-player" onClick={() => setJoining(true)}>
          Add player
        </button>
      </div>
      <div className="card">
        {game.players.map((p) => {
          const gone = isCashedOut(p);
          return (
            <div className="row" key={p.id} style={{ minHeight: 62 }}>
              <Avatar name={p.name} color={p.color} size={38} />
              <div className="grow">
                <div className="player-name">
                  <span className="player-name-text">{p.name}</span>
                  {p.paidCash && <span className="pill cash">CASH</span>}
                  {gone && <span className="pill host">OUT</span>}
                </div>
                <div className="t2 money">
                  {gone && p.cashedOutAt ? cashedLabel(p.cashedOutAt) : inLine(p, game.buyInCents, game.rebuys)}
                  {p.joinedAt ? ` · joined ${new Date(p.joinedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}
                </div>
              </div>
              {gone ? (
                <button type="button" className="linkish acc" onClick={() => undoCashOut(p.id)}>
                  Undo
                </button>
              ) : (
                <div className="row-actions">
                  <button type="button" className="outbtn" data-testid={`cash-out-${p.name}`} onClick={() => setLeaving(p.id)}>
                    Out
                  </button>
                  <button
                    type="button"
                    className="rebuy"
                    data-testid={`rebuy-${p.name}`}
                    onClick={() => {
                      setAmount(game.buyInCents);
                      setPending(p.id);
                    }}
                  >
                    <span>+</span>Rebuy
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="dock">
        <button type="button" className="btn end" data-testid="end-game" onClick={() => endGame()}>
          End Game & Count Chips
        </button>
        <div className="dock-links">
          <button type="button" className="linkish" onClick={() => setConfirmCancel(true)}>
            Cancel game
          </button>
          {game.rebuys.length > 0 && (
            <button type="button" className="linkish acc" onClick={() => undoRebuy()}>
              Undo rebuy
            </button>
          )}
        </div>
      </div>

      {player && plan && (
        <Sheet title={`Rebuy · ${player.name}`} onClose={() => setPending(null)}>
          <label className="field">
            Rebuy amount
            <MoneyField cents={amount} label={`Rebuy amount for ${player.name}`} onChange={setAmount} min={100} max={200000} />
          </label>
          <p className="note">
            {player.name} keeps every chip already in front of them. You are not taking any chips back. Hand over this extra stack, worth {formatMoney(amount)}.
          </p>
          {buyInBigBlinds(amount, game.bbCents) && <p className="bb-note">{buyInBigBlinds(amount, game.bbCents)}</p>}
          {plan.impossible ? (
            <p className="note">{plan.suggestion}</p>
          ) : plan.short ? (
            <p className="note">
              The box does not have every chip in that stack. Hand over the shorter list. The rebuy still adds {formatMoney(amount)}.
            </p>
          ) : null}
          {plan.lines.map((h) => (
            <div className="handoff" key={h.chip.id}>
              <span>
                {h.chip.name} · {formatMoney(h.chip.valueCents)}
              </span>
              <b>
                ×{h.give}
                {h.give < h.want ? ` of ${h.want}` : ""}
              </b>
            </div>
          ))}
          <div className="sheet-actions">
            <button
              type="button"
              className="btn"
              disabled={plan.impossible || amount <= 0}
              onClick={() => {
                const chipsGiven = Object.fromEntries(plan.lines.map((l) => [l.chip.id, l.give]));
                rebuy(player.id, amount, chipsGiven);
                setPending(null);
              }}
            >
              Add rebuy
            </button>
            <button type="button" className="btn sec2" onClick={() => setPending(null)}>
              Not now
            </button>
          </div>
        </Sheet>
      )}

      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      {leaving && game.players.some((p) => p.id === leaving) && (
        <CashOutSheet player={game.players.find((p) => p.id === leaving)!} onClose={() => setLeaving(null)} />
      )}

      {confirmCancel && (
        <Sheet title="Throw this game away?" onClose={() => setConfirmCancel(false)}>
          <p className="note">Nothing is saved to standings. The chip set and roster stay.</p>
          <div className="sheet-actions">
            <button type="button" className="btn sec2" onClick={() => setConfirmCancel(false)}>
              Keep playing
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "linear-gradient(180deg,#e05a52,#b33b36)" }}
              onClick={() => {
                setConfirmCancel(false);
                cancelGame();
              }}
            >
              Throw away
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function inLine(player: { id: string; buyIns: number }, buyInCents: number, rebuys: { playerId: string; cents: number }[]): string {
  const extra = rebuys.filter((r) => r.playerId === player.id);
  const total = playerInCents(player, buyInCents, extra.map((r) => ({ ...r, chips: {} })));
  const odd = extra.some((r) => r.cents !== buyInCents);
  const stacks = player.buyIns + extra.filter((r) => r.cents === buyInCents).length;
  if (!odd) return `In ${formatMoney(total)} · ${stacks} buy-in${stacks === 1 ? "" : "s"}`;
  const rebuySum = extra.reduce((s, r) => s + r.cents, 0);
  return `In ${formatMoney(total)} · buy-in ${formatMoney(player.buyIns * buyInCents)} · rebuy ${formatMoney(rebuySum)}`;
}
