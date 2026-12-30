import { useState } from "react";
import { PLAYER_COLORS } from "../lib/chips";
import { savedGameBalance, savedGameEditError } from "../lib/history-edit";
import { formatStake, isRealMoney } from "../lib/money";
import { capitalizeName } from "../lib/names";
import { uid, updateHistoryGame } from "../store";
import type { SavedGame } from "../types";
import { Avatar, Check, MoneyField, Nav, Toggle } from "../ui";
import { FamiliesSheet } from "./Families";

export function HistoryEdit({ game, onClose }: { game: SavedGame; onClose: () => void }) {
  const [draft, setDraft] = useState<SavedGame>(() => structuredClone(game));
  const [name, setName] = useState("");
  const [familiesOpen, setFamiliesOpen] = useState(false);
  const families = draft.families ?? [];
  const realMoney = isRealMoney(game);
  const balance = savedGameBalance(draft);
  const error = savedGameEditError(draft);

  function patchPlayer(id: string, patch: Partial<SavedGame["players"][number]>) {
    setDraft((current) => ({
      ...current,
      players: current.players.map((player) => (player.id === id ? { ...player, ...patch } : player)),
    }));
  }

  function addPlayer() {
    const next = capitalizeName(name);
    if (!next) return;
    const color = PLAYER_COLORS[draft.players.length % PLAYER_COLORS.length];
    setDraft((current) => ({
      ...current,
      players: [
        ...current.players,
        {
          id: uid(),
          name: next,
          color,
          paidCash: false,
          buyInCents: current.buyInCents,
          finalCents: 0,
          buyIns: 1,
        },
      ],
    }));
    setName("");
  }

  return (
    <div className="cover edit-cover">
      <Nav
        title="Edit game"
        right={
          <button type="button" className="navbtn" onClick={onClose}>
            Cancel
          </button>
        }
      />
      <p className="help" style={{ marginTop: 8 }}>
        Changes stay on this screen until you save. The game keeps its original date.
      </p>

      {balance.balanced ? (
        <div className="banner good">
          <Check />
          <div>Balanced · all {formatStake(balance.potCents)} of chips counted</div>
        </div>
      ) : (
        <div className="banner warn">
          <div className="warn-dot">!</div>
          <div>
            Count is {formatStake(Math.abs(balance.potCents - balance.countedCents))}{" "}
            {balance.countedCents < balance.potCents ? "short" : "over"}. Fix it before saving.
          </div>
        </div>
      )}

      {draft.players.map((player) => (
        <div className="card history-edit" key={player.id}>
          <div className="row">
            <Avatar name={player.name} color={player.color} />
            <input
              className="name-field grow"
              type="text"
              inputMode="text"
              enterKeyHint="done"
              aria-label={`Name, ${player.name}`}
              value={player.name}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="words"
              onChange={(event) => patchPlayer(player.id, { name: event.target.value })}
            />
            <button
              type="button"
              className="linkish danger"
              onClick={() =>
                setDraft((current) => {
                  const players = current.players.filter((row) => row.id !== player.id);
                  const ids = new Set(players.map((row) => row.id));
                  return { ...current, players, families: pruneDraftFamilies(current.families ?? [], ids) };
                })
              }
            >
              Remove
            </button>
          </div>
          <div className="row">
            <div className="grow t2">{player.paidCash ? "Handed cash for chips" : "No cash — settle at the end"}</div>
            {realMoney && (
              <Toggle
                on={player.paidCash}
                label={`Paid cash, ${player.name}`}
                onChange={(paidCash) => patchPlayer(player.id, { paidCash })}
              />
            )}
          </div>
          <div className="row">
            <div className="grow t1">Buy-in</div>
            <MoneyField
              cents={player.buyInCents}
              label={`${player.name} buy-in`}
              onChange={(buyInCents) => patchPlayer(player.id, { buyInCents })}
              max={5_000_000}
            />
          </div>
          <div className="row">
            <div className="grow t1">Buy-ins</div>
            <input
              className="pot-amt"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="done"
              aria-label={`${player.name} buy-ins`}
              value={player.buyIns ?? 1}
              onChange={(event) => {
                const buyIns = Number(event.target.value.replace(/[^\d]/g, ""));
                if (Number.isFinite(buyIns)) patchPlayer(player.id, { buyIns: Math.max(1, buyIns) });
              }}
            />
          </div>
          <div className="row">
            <div className="grow t1">Final chips</div>
            <MoneyField
              cents={player.finalCents}
              label={`${player.name} final chips`}
              onChange={(finalCents) => patchPlayer(player.id, { finalCents })}
              max={5_000_000}
            />
          </div>
        </div>
      ))}

      <form
        className="card row"
        style={{ marginTop: 10 }}
        onSubmit={(event) => {
          event.preventDefault();
          addPlayer();
        }}
      >
        <input
          className="add-field grow"
          type="text"
          inputMode="text"
          enterKeyHint="done"
          placeholder="Add player name"
          aria-label="Add player name"
          value={name}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="words"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="linkish acc">
          Add
        </button>
      </form>

      <button type="button" className="btn sec2" data-testid="edit-families" style={{ marginTop: 12 }} onClick={() => setFamiliesOpen(true)}>
        {families.length ? `Families · ${families.length}` : "Group into families"}
      </button>
      {families.length > 0 && (
        <p className="help" style={{ marginTop: 8 }}>
          {families.map((family) => family.name).join(" · ")} settle as one payment each. This changes only this saved game.
        </p>
      )}

      {error && balance.balanced && <p className="help">{error}</p>}

      <div className="dock">
        <button
          type="button"
          className="btn"
          data-testid="save-history-edit"
          disabled={!!error}
          onClick={() => {
            updateHistoryGame(draft);
            onClose();
          }}
        >
          Save changes
        </button>
      </div>
      {familiesOpen && (
        <FamiliesSheet
          players={draft.players}
          families={families}
          saved={[]}
          onChange={(next) => setDraft((current) => ({ ...current, families: next }))}
          onClose={() => setFamiliesOpen(false)}
        />
      )}
    </div>
  );
}

function pruneDraftFamilies(families: SavedGame["families"], ids: Set<string>) {
  return (families ?? [])
    .map((family) => ({ ...family, memberIds: family.memberIds.filter((id) => ids.has(id)) }))
    .filter((family) => family.memberIds.length >= 2);
}
