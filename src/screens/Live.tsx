import { useState } from "react";
import { cashCollectedCents, potCents, rebuyHandoff } from "../lib/game";
import { formatMoney } from "../lib/money";
import { cancelGame, endGame, rebuy, undoRebuy, useApp } from "../store";
import { Avatar, Nav, Sheet, Stepper } from "../ui";

export function LiveScreen() {
  const app = useApp();
  const { game } = app;
  const chips = game.chips ?? [];
  const pot = potCents(game);
  const cash = cashCollectedCents(game);
  const owed = pot - cash;
  const buyIns = game.players.reduce((s, p) => s + p.buyIns, 0);
  const rebuys = buyIns - game.players.length;
  const cashPct = pot > 0 ? Math.round((cash / pot) * 100) : 0;
  const [pending, setPending] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const player = game.players.find((p) => p.id === pending);
  const hand = player ? rebuyHandoff(game.stack ?? {}, chips, game.players.map((p) => p.buyIns)) : [];
  const short = hand.some((h) => h.give < h.want);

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
              {buyIns} buy-in{buyIns === 1 ? "" : "s"}
            </div>
            <div className="t2" style={{ fontSize: 12 }}>
              {rebuys} rebuy{rebuys === 1 ? "" : "s"}
            </div>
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
        <b className="quiet">Tap Rebuy to add {formatMoney(game.buyInCents)}</b>
      </div>
      <div className="card">
        {game.players.map((p) => (
          <div className="row" key={p.id} style={{ minHeight: 62 }}>
            <Avatar name={p.name} color={p.color} size={38} />
            <div className="grow">
              <div className="t1" style={{ display: "flex", alignItems: "center", gap: 7 }}>
                {p.name}
                {p.paidCash && <span className="pill cash">CASH</span>}
              </div>
              <div className="t2 money">
                In {formatMoney(p.buyIns * game.buyInCents)} · {p.buyIns} buy-in{p.buyIns === 1 ? "" : "s"}
              </div>
            </div>
            <button type="button" className="rebuy" data-testid={`rebuy-${p.name}`} onClick={() => setPending(p.id)}>
              <span>+</span>Rebuy
            </button>
          </div>
        ))}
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

      {player && (
        <Sheet title={`Rebuy · ${player.name}`} onClose={() => setPending(null)}>
          <p className="note" style={{ marginBottom: 8 }}>
            {short
              ? "The box is short on some colors. Hand over what's left — the buy-in still counts."
              : `Hand ${player.name} these chips (${formatMoney(game.buyInCents)}).`}
          </p>
          {hand.map((h) => (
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
          {hand.length === 0 && <p className="note">No starting stack was saved. The buy-in is still added.</p>}
          <div className="sheet-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                rebuy(player.id);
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
