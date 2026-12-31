import { useMemo, useState } from "react";
import { chipsRemaining, hiddenCountChips, playerInCents, playerStackCents, visibleCountChips } from "../lib/game";
import { cashOutLine } from "../lib/leaderboard";
import { formatMoney } from "../lib/money";
import { countFromWeight, formatGrams, parseGramsToCg } from "../lib/weight";
import { capitalizeName } from "../lib/names";
import { uniqueRegulars } from "../lib/roster";
import { cashOutPlayer, hideColor, joinPlayer, revealColor, useApp } from "../store";
import { AddColor } from "./Count";
import { HandoffEditor, useChipHandoff } from "./Handoff";
import type { GamePlayer, SnapChip } from "../types";
import { ChipFace, EditableCount, MoneyField, PlainInput, Sheet, StepButton, Toggle } from "../ui";

export function JoinSheet({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const { game } = app;
  const chips = game.chips ?? [];
  const [name, setName] = useState("");
  const [paidCash, setPaidCash] = useState(false);
  const seated = new Set(game.players.map((p) => p.name.toLowerCase()));
  const regulars = uniqueRegulars(app.roster).filter((r) => !seated.has(r.name.toLowerCase()));
  const left = useMemo(
    () => chipsRemaining(chips, game.players, game.stack, game.rebuys),
    [chips, game.players, game.stack, game.rebuys],
  );
  const handoff = useChipHandoff(chips, left, game.buyInCents, game.bbCents);
  const seatedName = capitalizeName(name.trim());

  return (
    <Sheet title="Seat a new player" className="handoff-sheet" onClose={onClose}>
      <div className="sheet-scroll">
        <label className="field">
          Name
          <PlainInput className="plain-field" aria-label="New player name" autoCapitalize="words" value={name} placeholder="Name" onChange={(e) => setName(e.target.value)} />
        </label>
        {regulars.length > 0 && (
          <div className="regulars" style={{ marginBottom: 12 }}>
            {regulars.map((r) => (
              <button key={r.id} type="button" onClick={() => setName(capitalizeName(r.name))}>
                + {capitalizeName(r.name)}
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ paddingLeft: 0, paddingRight: 0 }}>
          <div className="grow">
            <div className="t1">Paid cash?</div>
            <div className="t2">{paidCash ? "Handing cash for chips" : "No cash — settle at the end"}</div>
          </div>
          <Toggle on={paidCash} label="Paid cash for the buy-in" onChange={setPaidCash} />
        </div>
        <HandoffEditor
          handoff={handoff}
          amountLabel="Buy-in"
          caption={seatedName ? `Hand ${seatedName} these chips.` : "Hand them these chips."}
        />
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="btn"
          data-testid="seat-player"
          disabled={!name.trim() || handoff.status.tone !== "ok"}
          onClick={() => {
            if (joinPlayer(name, paidCash, { cents: handoff.amount, chips: handoff.counts })) onClose();
          }}
        >
          Seat them
        </button>
        <button type="button" className="btn sec2" onClick={onClose}>
          Not now
        </button>
      </div>
    </Sheet>
  );
}

export function CashOutSheet({ player, onClose }: { player: GamePlayer; onClose: () => void }) {
  const app = useApp();
  const allChips = app.game.chips ?? [];
  const chips = visibleCountChips(allChips, app.game.stack, app.game.extraColorIds);
  const hidden = hiddenCountChips(allChips, app.game.stack, app.game.extraColorIds);
  const weighed = chips.some((c) => (c.weightCg ?? 0) > 0);
  const [mode, setMode] = useState<GamePlayer["countMode"]>(weighed ? "weight" : "chips");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const draft: GamePlayer = { ...player, countMode: mode, chipCounts: counts, chipWeights: weights, totalCents: total };
  const finalCents = playerStackCents(draft, app.game.chips ?? []);
  const buyIn = playerInCents(player, app.game.buyInCents, app.game.rebuys);

  return (
    <Sheet title={`Cash out · ${player.name}`} onClose={onClose}>
      {note ? (
        <>
          <p className="note">{note}</p>
          <p className="note">
            In {formatMoney(buyIn)} · out {formatMoney(finalCents)}. They stay on the leaderboard and in the final settle.
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="seg sm" style={{ marginBottom: 10 }}>
            <button type="button" className={mode === "chips" ? "on" : ""} onClick={() => setMode("chips")}>
              By chips
            </button>
            <button type="button" className={mode === "weight" ? "on" : ""} onClick={() => setMode("weight")}>
              By weight
            </button>
            <button type="button" className={mode === "total" ? "on" : ""} onClick={() => setMode("total")}>
              By $
            </button>
          </div>
          {mode === "total" ? (
            <MoneyField cents={total} label={`${player.name} cash-out total`} onChange={setTotal} max={5000000} />
          ) : mode === "weight" ? (
            <>
              <WeightDraft chips={chips} weights={weights} extraIds={app.game.extraColorIds ?? []} onChange={setWeights} onRemove={hideColor} />
              <AddColor hidden={hidden} onAdd={revealColor} />
            </>
          ) : (
            <>
              {chips.map((c) => {
                const n = counts[c.id] ?? 0;
                const extra = (app.game.extraColorIds ?? []).includes(c.id);
                return (
                  <div className="row" key={c.id} style={{ paddingLeft: 0, paddingRight: 0 }}>
                    <ChipFace chip={c} size={28} />
                    <div className="grow t1" style={{ fontSize: 16 }}>
                      {c.name}
                    </div>
                    {extra && n === 0 && (
                      <button type="button" className="linkish" aria-label={`Remove ${c.name}`} onClick={() => hideColor(c.id)}>
                        Remove
                      </button>
                    )}
                    <StepButton sign="−" label={`Fewer ${c.name}`} disabled={n <= 0} onClick={() => setCounts({ ...counts, [c.id]: Math.max(0, n - 1) })} />
                    <EditableCount id={`cash-${c.id}`} name={c.name} count={n} onCommit={(next) => setCounts({ ...counts, [c.id]: next })} />
                    <StepButton sign="+" tone="plus" label={`More ${c.name}`} onClick={() => setCounts({ ...counts, [c.id]: n + 1 })} />
                  </div>
                );
              })}
              <AddColor hidden={hidden} onAdd={revealColor} />
            </>
          )}
          <p className="note">
            Walking with {formatMoney(finalCents)}. Money still on the table drops by that amount.
          </p>
          <div className="sheet-actions">
            <button
              type="button"
              className="btn"
              data-testid="confirm-cash-out"
              onClick={() => {
                cashOutPlayer(player.id, { countMode: mode, chipCounts: counts, chipWeights: weights, totalCents: total });
                setNote(cashOutLine({ name: player.name, paidCash: player.paidCash, buyInCents: buyIn, finalCents }));
              }}
            >
              Cash {player.name} out
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function GramBox({ cg, label, onCommit }: { cg: number; label: string; onCommit: (cg: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <PlainInput
      className="plain-field"
      style={{ width: 88, textAlign: "right" }}
      inputMode="decimal"
      aria-label={label}
      value={text ?? (cg ? formatGrams(cg) : "")}
      placeholder="0.00"
      onFocus={() => setText(cg ? formatGrams(cg) : "")}
      onBlur={() => setText(null)}
      onChange={(e) => {
        setText(e.target.value);
        if (!e.target.value.trim()) {
          onCommit(0);
          return;
        }
        const parsed = parseGramsToCg(e.target.value);
        if (parsed !== null) onCommit(parsed);
      }}
    />
  );
}

function WeightDraft({
  chips,
  weights,
  extraIds,
  onChange,
  onRemove,
}: {
  chips: SnapChip[];
  weights: Record<string, number>;
  extraIds: string[];
  onChange: (next: Record<string, number>) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div>
      <p className="note">Weigh one color at a time. Tare the scale with the tray first.</p>
      {chips.map((c) => {
        const each = c.weightCg ?? 0;
        const pile = weights[c.id] ?? 0;
        const result = each > 0 ? countFromWeight(pile, each) : null;
        const extra = extraIds.includes(c.id);
        return (
          <div className="row" key={c.id} style={{ paddingLeft: 0, paddingRight: 0 }}>
            <ChipFace chip={c} size={28} />
            <div className="grow">
              <div className="t1" style={{ fontSize: 16 }}>
                {c.name}
                {extra && pile === 0 && (
                  <button type="button" className="linkish" style={{ marginLeft: 8 }} aria-label={`Remove ${c.name}`} onClick={() => onRemove(c.id)}>
                    Remove
                  </button>
                )}
              </div>
              <div className="t2" style={result?.uncertain ? { color: "var(--amber)" } : undefined}>
                {each <= 0 ? "Add a weight in Chips" : pile === 0 ? `${formatGrams(each)} g each` : result?.uncertain ? `≈ ${result.count} (check)` : `${result?.count ?? 0} chips`}
              </div>
            </div>
            {each > 0 && <GramBox label={`${c.name} cash-out grams`} cg={pile} onCommit={(cg) => onChange({ ...weights, [c.id]: cg })} />}
          </div>
        );
      })}
    </div>
  );
}

export function cashedLabel(iso: string): string {
  const time = new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `Cashed out ${time}`;
}
