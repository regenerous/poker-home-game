import { useState } from "react";
import { PLAYER_COLORS } from "../lib/chips";
import { buildManualGame, dateToSavedAt, manualGameError, manualNetSum, savedAtToDate } from "../lib/manual-game";
import { formatSignedStake, formatStake, parseDollarsToCents } from "../lib/money";
import { capitalizeName } from "../lib/names";
import { uniqueRegulars } from "../lib/roster";
import { addManualGame, uid, updateManualGame, useApp } from "../store";
import type { SavedGame } from "../types";
import { Nav, Sheet } from "../ui";

type DraftPlayer = { id: string; name: string; color: string; netCents: number; amount: string; negative: boolean };

export function ManualGameScreen({ game, onClose }: { game?: SavedGame; onClose: () => void }) {
  const app = useApp();
  const [date, setDate] = useState(game ? savedAtToDate(game.savedAt) : savedAtToDate(new Date().toISOString()));
  const [realMoney, setRealMoney] = useState(game ? game.realMoney !== false : true);
  const [players, setPlayers] = useState<DraftPlayer[]>(
    game
      ? game.players.map((player) => {
          const netCents = player.finalCents - player.buyInCents;
          return {
            id: player.id,
            name: player.name,
            color: player.color,
            netCents,
            amount: (Math.abs(netCents) / 100).toFixed(2),
            negative: netCents < 0,
          };
        })
      : [],
  );
  const [typed, setTyped] = useState("");
  const [confirm, setConfirm] = useState(false);
  const sum = manualNetSum(players);
  const error = manualGameError(players, date);
  const seated = new Set(players.map((player) => player.name.trim().toLowerCase()));
  const regulars = uniqueRegulars(app.roster).filter((player) => !seated.has(player.name.trim().toLowerCase()));

  function addNamed(name: string) {
    const next = capitalizeName(name);
    if (!next || seated.has(next.toLowerCase())) return;
    setPlayers((current) => [
      ...current,
      { id: uid(), name: next, color: PLAYER_COLORS[current.length % PLAYER_COLORS.length], netCents: 0, amount: "", negative: false },
    ]);
    setTyped("");
  }

  function save() {
    if (error) return;
    const saved = buildManualGame({
      id: game?.id ?? uid(),
      savedAt: dateToSavedAt(date),
      realMoney,
      players,
    });
    if (game) updateManualGame(saved);
    else addManualGame(saved);
    onClose();
  }

  return (
    <div className="cover edit-cover">
      <Nav
        title={game ? "Edit game" : "Add game"}
        right={
          <button type="button" className="navbtn" onClick={onClose}>
            Cancel
          </button>
        }
      />
      <p className="help" style={{ marginTop: 8 }}>
        Enter the results from a game that wasn't tracked live. Wins and losses should add up to $0.00.
      </p>

      <label className="field manual-date">
        Date
        <input className="plain-field" type="date" aria-label="Game date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>

      <div className="seg manual-money" role="group" aria-label="Money kind">
        <button type="button" className={realMoney ? "on" : ""} onClick={() => setRealMoney(true)}>
          Real money
        </button>
        <button type="button" className={!realMoney ? "on" : ""} onClick={() => setRealMoney(false)}>
          Play money
        </button>
      </div>

      {regulars.length > 0 && (
        <div className="regulars" style={{ marginBottom: 10 }}>
          {regulars.map((player) => (
            <button key={player.id} type="button" className="regular" onClick={() => addNamed(player.name)}>
              + {player.name}
            </button>
          ))}
        </div>
      )}

      <form
        className="card row"
        onSubmit={(event) => {
          event.preventDefault();
          addNamed(typed);
        }}
      >
        <input
          className="add-field grow"
          placeholder="Add player name"
          aria-label="Add player name"
          value={typed}
          autoCapitalize="words"
          onChange={(event) => setTyped(event.target.value)}
        />
        <button type="submit" className="linkish acc">
          Add player
        </button>
      </form>

      {players.map((player) => (
        <div className="card history-edit" key={player.id}>
          <div className="row">
            <div className="grow t1">{player.name}</div>
            <button
              type="button"
              className="linkish danger"
              onClick={() => setPlayers((current) => current.filter((row) => row.id !== player.id))}
            >
              Remove
            </button>
          </div>
          <div className="row">
            <button
              type="button"
              className="pot-amt"
              aria-label={`${player.name} win or loss`}
              onClick={() =>
                setPlayers((current) =>
                  current.map((row) =>
                    row.id === player.id ? { ...row, negative: !row.negative, netCents: row.netCents === 0 ? 0 : -row.netCents } : row,
                  ),
                )
              }
            >
              {player.negative ? "−" : "+"}
            </button>
            <input
              className="money-field history-money"
              inputMode="decimal"
              aria-label={`${player.name} amount`}
              placeholder="0.00"
              value={player.amount}
              onChange={(event) => {
                const amount = event.target.value;
                const parsed = parseDollarsToCents(amount);
                setPlayers((current) =>
                  current.map((row) =>
                    row.id === player.id
                      ? { ...row, amount, netCents: parsed === null ? 0 : (row.negative ? -1 : 1) * Math.abs(parsed) }
                      : row,
                  ),
                );
              }}
            />
            <div className={player.netCents < 0 ? "money neg" : "money pos"}>{formatSignedStake(player.netCents)}</div>
          </div>
        </div>
      ))}

      <div className="sumline">
        Wins and losses add up to <b>{formatSignedStake(sum)}</b>
      </div>
      {players.length > 0 && sum !== 0 && (
        <div className="banner warn">
          <div className="warn-dot">!</div>
          <div>These results are {formatStake(Math.abs(sum))} {sum > 0 ? "over" : "short"} of $0.00. You can still save.</div>
        </div>
      )}
      {error && <p className="help">{error}</p>}

      <div className="dock">
        <button
          type="button"
          className="btn"
          data-testid="save-manual-game"
          disabled={!!error}
          onClick={() => (sum === 0 ? save() : setConfirm(true))}
        >
          Save game
        </button>
      </div>

      {confirm && (
        <Sheet title="Save anyway?" onClose={() => setConfirm(false)}>
          <p className="note">Wins and losses add up to {formatSignedStake(sum)}, not $0.00. Save this game anyway?</p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn sec2"
              onClick={() => {
                setConfirm(false);
                save();
              }}
            >
              Save anyway
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
