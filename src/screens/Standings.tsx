import { useState } from "react";
import { seatsFromSaved } from "../lib/game";
import { buyInBigBlinds, formatMoney, formatSigned, smallBlindOfBigBlind } from "../lib/money";
import { familySubtitle, settleWithFamilies, settlementShareLines } from "../lib/settle";
import { averageCents, formatWhen, standings } from "../lib/standings";
import { Leaderboard } from "./Leaderboard";
import { closeHistory, deleteHistory, openHistory, openSettings, setStandingsTab, useApp } from "../store";
import type { SavedGame } from "../types";
import { Avatar, IconGear, Nav, Sheet } from "../ui";

export function StandingsScreen() {
  const app = useApp();
  const rows = standings(app.history, app.standingsTab);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.netCents)));
  const sum = rows.reduce((s, r) => s + r.netCents, 0);

  return (
    <>
      <Nav
        title="Standings"
        right={
          <button type="button" className="iconbtn" aria-label="Settings" onClick={() => openSettings()}>
            <IconGear />
          </button>
        }
      />
      <div className="seg" style={{ margin: "10px 0 12px" }}>
        <button type="button" className={app.standingsTab === "tonight" ? "on" : ""} onClick={() => setStandingsTab("tonight")}>
          Tonight
        </button>
        <button type="button" className={app.standingsTab === "all" ? "on" : ""} onClick={() => setStandingsTab("all")}>
          All-time
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          {app.standingsTab === "tonight"
            ? "No games saved today. Finish a game and it lands here."
            : "Standings show up after you save a game."}
        </div>
      ) : (
        <>
          <div className="card">
            {rows.map((r, i) => (
              <div className="row" key={r.name} style={{ minHeight: 76, padding: "10px 14px" }}>
                <div className={i < 3 ? `rank m${i}` : "rank"}>{i + 1}</div>
                <Avatar name={r.name} color={r.color} size={40} />
                <div className="grow">
                  <div className="t1">{r.name}</div>
                  <div className="t2">
                    {app.standingsTab === "all"
                      ? `${r.games} game${r.games === 1 ? "" : "s"} played`
                      : `In ${formatMoney(r.buyInCents)} · Out ${formatMoney(r.finalCents)}${r.games > 1 ? ` · ${r.games} games` : ""}`}
                  </div>
                  <div className="bar">
                    <div
                      style={{
                        width: `${Math.max(6, Math.round((Math.abs(r.netCents) / max) * 100))}%`,
                        background: r.netCents >= 0 ? "var(--green)" : "var(--red)",
                      }}
                    />
                  </div>
                </div>
                <div style={{ textAlign: "right", minWidth: 78 }}>
                  <div className={r.netCents >= 0 ? "money pos" : "money neg"} style={{ fontSize: 21, fontWeight: 800 }}>
                    {formatSigned(r.netCents)}
                  </div>
                  {app.standingsTab === "all" && (
                    <div className="t2" style={{ fontSize: 11.5 }}>
                      {formatSigned(averageCents(r.netCents, r.games))} / game
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="sumline">
            Wins and losses add up to <b>{formatMoney(sum)}</b>
          </div>
        </>
      )}

      {app.standingsTab === "all" && app.history.length > 0 && (
        <>
          <div className="sec">Past games</div>
          <div className="card">
            {app.history.map((g) => {
              const pot = g.players.reduce((s, p) => s + p.buyInCents, 0);
              const top = [...g.players].sort((a, b) => b.finalCents - b.buyInCents - (a.finalCents - a.buyInCents))[0];
              const net = top ? top.finalCents - top.buyInCents : 0;
              return (
                <button key={g.id} type="button" className="row" onClick={() => openHistory(g.id)}>
                  <div className="grow">
                    <div className="t1">{formatWhen(g.savedAt)}</div>
                    <div className="t2">
                      {g.players.length} players · {formatMoney(pot)} in play
                    </div>
                  </div>
                  <div className={net >= 0 ? "money pos" : "money neg"} style={{ fontWeight: 800 }}>
                    {top ? `${top.name.split(" ")[0]} ${formatSigned(net)}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

export function HistoryScreen({ id }: { id: string }) {
  const app = useApp();
  const game = app.history.find((g) => g.id === id);
  const [confirm, setConfirm] = useState(false);
  if (!game) return null;
  return (
    <div className="cover">
      <Nav
        title={formatWhen(game.savedAt)}
        right={
          <button type="button" className="navbtn" onClick={() => closeHistory()}>
            Done
          </button>
        }
      />
      <GameSummary game={game} />
      <div className="dock">
        <button type="button" className="linkish danger" onClick={() => setConfirm(true)}>
          Delete this game
        </button>
      </div>
      {confirm && (
        <Sheet title="Delete this game?" onClose={() => setConfirm(false)}>
          <p className="note">It leaves standings and can't be undone unless you have a backup.</p>
          <div className="sheet-actions">
            <button type="button" className="btn sec2" onClick={() => setConfirm(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "linear-gradient(180deg,#e05a52,#b33b36)" }}
              onClick={() => deleteHistory(game.id)}
            >
              Delete
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function GameSummary({ game }: { game: SavedGame }) {
  const result = settleWithFamilies(seatsFromSaved(game), game.families ?? []);
  return (
    <>
      {(buyInBigBlinds(game.buyInCents, game.bbCents) || smallBlindOfBigBlind(game.sbCents, game.bbCents)) && (
        <p className="bb-note" style={{ marginTop: 12 }}>
          {formatMoney(game.buyInCents)} buy-in {buyInBigBlinds(game.buyInCents, game.bbCents)}
          <br />
          {smallBlindOfBigBlind(game.sbCents, game.bbCents)}
        </p>
      )}
      <div style={{ marginTop: 12 }}>
        <Leaderboard
          buyInCents={game.buyInCents}
          startedAt={game.startedAt ? new Date(game.startedAt) : null}
          endedAt={game.endedAt ? new Date(game.endedAt) : new Date(game.savedAt)}
          players={game.players.map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            buyInCents: p.buyInCents,
            finalCents: p.finalCents,
            buyIns: p.buyIns,
            joinedLate: p.joinedLate,
            cashedOutAt: p.cashedOutAt,
          }))}
          settlement={settlementShareLines(result)}
        />
      </div>
      <div className="sec">Settlement</div>
      <div className="card">
        {result.groups
          .filter((group) => group.even)
          .map((group) => (
            <div className="row" key={group.id} style={{ minHeight: 48 }}>
              <div className="grow">
                <div className="t1" style={{ fontSize: 16 }}>
                  {group.name} · Even
                </div>
                <div className="t2">{familySubtitle(group)}</div>
              </div>
            </div>
          ))}
        {result.payments.map((p) => {
          const group = result.groups.find((item) => item.id === p.fromId || item.id === p.toId);
          return (
            <div className="row" key={p.id} style={{ minHeight: 48 }}>
              <div className="grow">
                <div className="t1" style={{ fontSize: 16 }}>
                  {p.fromName} pays {p.toName}
                  {p.kind === "cash-out" ? " cash" : ""}
                </div>
                {group && <div className="t2">{familySubtitle(group)}</div>}
              </div>
              <div className="money" style={{ fontWeight: 800 }}>
                {formatMoney(p.amountCents)}
              </div>
            </div>
          );
        })}
        {result.payments.length === 0 && (
          <div className="row">
            <div className="t2">Everyone broke even.</div>
          </div>
        )}
      </div>
    </>
  );
}
