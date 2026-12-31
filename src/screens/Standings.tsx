import { useState } from "react";
import { bankrollSeries } from "../lib/bankroll";
import { BankrollChart } from "./BankrollChart";
import { seatsFromSaved } from "../lib/game";
import { buyInBigBlinds, formatMoney, formatSignedStake, formatStake, isRealMoney, smallBlindOfBigBlind } from "../lib/money";
import { familySubtitle, settleWithFamilies, settlementForShare } from "../lib/settle";
import { rankMarker } from "../lib/leaderboard";
import { averageCents, formatWhen, standings, type StandingRow } from "../lib/standings";
import { paintStandings, STANDINGS_SHARE_SCALE, STANDINGS_SHARE_W, standingsShareHeight } from "../lib/share-standings";
import { Leaderboard } from "./Leaderboard";
import { closeHistory, deleteHistory, openHistory, openSettings, setHistoryRealMoney, setStandingsKind, setStandingsTab, showFlash, useApp } from "../store";
import type { SavedGame } from "../types";
import { Avatar, IconGear, Nav, Sheet } from "../ui";
import { HistoryEdit } from "./HistoryEdit";
import { ManualGameScreen } from "./ManualGame";

export function StandingsScreen() {
  const app = useApp();
  const realMoney = app.standingsKind !== "play";
  const rows = standings(app.history, app.standingsTab, new Date(), app.standingsKind);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.netCents)));
  const sum = rows.reduce((s, r) => s + r.netCents, 0);
  const past = app.history.filter((game) => (realMoney ? isRealMoney(game) : !isRealMoney(game)));
  const [expanded, setExpanded] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const rowKeys = rows.map((row) => row.name.trim().toLowerCase());
  const pastByDate = [...past].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  if (adding) return <ManualGameScreen onClose={() => setAdding(false)} />;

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
      <div className="seg" style={{ margin: "10px 0 8px" }} role="group" aria-label="Money kind">
        <button type="button" className={realMoney ? "on" : ""} onClick={() => setStandingsKind("real")}>
          Real money
        </button>
        <button type="button" className={!realMoney ? "on" : ""} onClick={() => setStandingsKind("play")}>
          Play money
        </button>
      </div>
      <div className="seg" style={{ margin: "0 0 12px" }}>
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
          <div className="bankroll-actions">
            <button type="button" className="linkish acc" data-testid="share-standings" onClick={() => void shareStandings(rows, app.standingsKind, app.standingsTab)}>
              Share
            </button>
            <button type="button" className="linkish acc" data-testid="expand-all" onClick={() => setExpanded(rowKeys)}>
              Expand all
            </button>
            <button type="button" className="linkish" data-testid="collapse-all" onClick={() => setExpanded([])}>
              Collapse all
            </button>
          </div>
          <div className="card">
            {rows.map((r) => {
              const key = r.name.trim().toLowerCase();
              const open = expanded.includes(key);
              return (
                <div key={r.name}>
                  <button
                    type="button"
                    className="row standings-row"
                    aria-expanded={open}
                    onClick={() => setExpanded((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))}
                  >
                    <div className={r.rank <= 3 ? "final-rank medal" : "final-rank num"} aria-label={`Place ${r.rank}`}>
                      {rankMarker(r.rank)}
                    </div>
                    <Avatar name={r.name} color={r.color} size={40} />
                    <div className="grow">
                      <div className="t1">{r.name}</div>
                      <div className="t2">
                        {app.standingsTab === "all"
                          ? `${r.games} game${r.games === 1 ? "" : "s"} played`
                          : r.buyInCents === 0
                            ? `${r.games} game${r.games === 1 ? "" : "s"}`
                            : `In ${formatStake(r.buyInCents)} · Out ${formatStake(r.finalCents)}${r.games > 1 ? ` · ${r.games} games` : ""}`}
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
                        {formatSignedStake(r.netCents)}
                      </div>
                      {app.standingsTab === "all" && (
                        <div className="t2" style={{ fontSize: 11.5 }}>
                          {formatSignedStake(averageCents(r.netCents, r.games))} / game
                        </div>
                      )}
                    </div>
                  </button>
                  {open && (
                    <BankrollChart
                      name={r.name}
                      points={bankrollSeries(app.history, r.name, app.standingsTab, new Date(), app.standingsKind)}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="sumline">
            Wins and losses add up to <b>{formatStake(sum)}</b>
          </div>
        </>
      )}

      {app.standingsTab === "all" && (
        <>
          <div className="sec past-head">
            <button type="button" className="linkish acc past-add" data-testid="add-game" onClick={() => setAdding(true)}>
              +Add Game
            </button>
            <span>Past games</span>
          </div>
          <div className="card">
            {pastByDate.map((g) => {
              const pot = g.players.reduce((s, p) => s + p.buyInCents, 0);
              const top = [...g.players].sort((a, b) => b.finalCents - b.buyInCents - (a.finalCents - a.buyInCents))[0];
              const net = top ? top.finalCents - top.buyInCents : 0;
              return (
                <button key={g.id} type="button" className="row" onClick={() => openHistory(g.id)}>
                  <div className="grow">
                    <div className="t1">{formatWhen(g.savedAt)}</div>
                    <div className="t2">
                      {g.manual
                        ? `${g.players.length} players · Entered by hand${isRealMoney(g) ? "" : " · Play money"}`
                        : `${g.players.length} players · ${formatStake(pot)} in play${isRealMoney(g) ? "" : " · Play money"}`}
                    </div>
                  </div>
                  <div className={net >= 0 ? "money pos" : "money neg"} style={{ fontWeight: 800 }}>
                    {top ? `${top.name.split(" ")[0]} ${formatSignedStake(net)}` : ""}
                  </div>
                </button>
              );
            })}
            {pastByDate.length === 0 && <div className="row"><div className="t2">No saved games yet.</div></div>}
          </div>
        </>
      )}
    </>
  );
}

async function shareStandings(rows: StandingRow[], kind: "real" | "play", mode: "tonight" | "all") {
  const canvas = document.createElement("canvas");
  canvas.width = STANDINGS_SHARE_W * STANDINGS_SHARE_SCALE;
  canvas.height = standingsShareHeight(rows.length) * STANDINGS_SHARE_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(STANDINGS_SHARE_SCALE, STANDINGS_SHARE_SCALE);
  paintStandings(ctx, rows, kind, mode, new Date());
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const file = new File([blob], "home-game-standings.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Home Game • Standings" });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "home-game-standings.png";
  link.click();
  URL.revokeObjectURL(url);
  showFlash("Standings image saved");
}

export function HistoryScreen({ id }: { id: string }) {
  const app = useApp();
  const game = app.history.find((g) => g.id === id);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  if (!game) return null;
  if (editing) {
    return game.manual ? <ManualGameScreen game={game} onClose={() => setEditing(false)} /> : <HistoryEdit game={game} onClose={() => setEditing(false)} />;
  }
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
      <button type="button" className="btn sec2" data-testid="edit-history" style={{ marginTop: 12 }} onClick={() => setEditing(true)}>
        Edit game
      </button>
      <GameSummary game={game} />
      <MoneySwitch game={game} />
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

function MoneySwitch({ game }: { game: SavedGame }) {
  const realMoney = isRealMoney(game);
  const [pending, setPending] = useState<boolean | null>(null);
  return (
    <>
      <div className="seg" style={{ margin: "14px 0 8px" }} role="group" aria-label="Money kind">
        <button type="button" className={realMoney ? "on" : ""} onClick={() => !realMoney && setPending(true)}>
          Real money
        </button>
        <button type="button" className={!realMoney ? "on" : ""} onClick={() => realMoney && setPending(false)}>
          Play money
        </button>
      </div>
      {pending !== null && (
        <Sheet title={pending ? "Switch to real money?" : "Switch to play money?"} onClose={() => setPending(null)}>
          <p className="note">
            {pending
              ? "This game moves into Real money standings, and settlement is shown from the saved chips and buy-ins."
              : "This game moves into Play money standings, and settlement is hidden."}
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn sec2"
              onClick={() => {
                setHistoryRealMoney(game.id, pending);
                setPending(null);
              }}
            >
              Switch
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function GameSummary({ game }: { game: SavedGame }) {
  const realMoney = isRealMoney(game);
  const result = settleWithFamilies(seatsFromSaved(game), game.families ?? []);
  return (
    <>
      {!realMoney && <div className="play-badge" style={{ marginTop: 12 }}>Play money</div>}
      {game.manual && <div className="play-badge" style={{ marginTop: 12 }}>Entered by hand</div>}
      {!game.manual && (buyInBigBlinds(game.buyInCents, game.bbCents) || smallBlindOfBigBlind(game.sbCents, game.bbCents)) && (
        <p className="bb-note" style={{ marginTop: 12 }}>
          {formatStake(game.buyInCents)} buy-in {buyInBigBlinds(game.buyInCents, game.bbCents)}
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
          settlement={settlementForShare(realMoney, result)}
          playMoney={!realMoney}
          netsOnly={!!game.manual}
        />
      </div>
      {realMoney && <div className="sec">Settlement</div>}
      {realMoney && (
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
      )}
    </>
  );
}
