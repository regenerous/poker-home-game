import { useState } from "react";
import { cashedOutCents, colorsOverOwned, countedOnTable, hiddenCountChips, isCashedOut, playerStackCents, tableTargetCents, visibleCountChips } from "../lib/game";
import { formatStake, isRealMoney } from "../lib/money";
import { countFromWeight, formatGrams, parseGramsToCg } from "../lib/weight";
import {
  bumpChip,
  confirmPlayer,
  goToStep,
  hideColor,
  openSettle,
  revealColor,
  setCountMode,
  setCounting,
  setChipCount,
  setChipWeight,
  setPlayerTotal,
  useApp,
} from "../store";
import type { GamePlayer, SnapChip } from "../types";
import { Avatar, Check, ChipFace, EditableCount, MoneyField, Nav, PlainInput, PlayMoneyBar, StepButton, Stepper } from "../ui";

export function CountScreen() {
  const app = useApp();
  const { game } = app;
  const allChips = game.chips ?? [];
  const chips = visibleCountChips(allChips, game.stack, game.extraColorIds);
  const hidden = hiddenCountChips(allChips, game.stack, game.extraColorIds);
  const over = colorsOverOwned(game.players, allChips);
  const playing = game.players.filter((p) => !isCashedOut(p));
  const pot = tableTargetCents(game, allChips);
  const counted = countedOnTable(game, allChips);
  const walked = cashedOutCents(game, allChips);
  const diff = pot - counted;
  const allDone = playing.length > 0 && playing.every((p) => p.confirmed);
  const balanced = allDone && diff === 0;
  const active =
    playing.find((p) => p.id === game.countingId && !p.confirmed) ?? playing.find((p) => !p.confirmed) ?? null;
  const done = playing.filter((p) => p.confirmed);
  const waiting = playing.filter((p) => !p.confirmed && p.id !== active?.id);
  const pct = pot > 0 ? Math.min(100, Math.max(0, (counted / pot) * 100)) : 0;

  return (
    <>
      <Nav
        title="Count Chips"
        right={
          <button type="button" className={balanced ? "navbtn" : "navbtn dim"} disabled={!balanced} data-testid="settle" onClick={() => openSettle()}>
            {isRealMoney(game) ? "Settle" : "Results"}
          </button>
        }
      />
      <Stepper step={4} onBack={(n) => n === 3 && goToStep("live")} />
      {!isRealMoney(game) && <PlayMoneyBar realMoney={false} />}

      <div className={balanced ? "card count-card ok" : "card count-card short"}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div>
            <div className="kicker" style={{ fontSize: 11.5 }}>
              Chips counted / still on the table
            </div>
            <div className="money" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }} data-testid="counted">
              {formatStake(counted, isRealMoney(game))} <span style={{ color: "var(--sub)", fontSize: 16, fontWeight: 600 }}>/ {formatStake(pot, isRealMoney(game))}</span>
            </div>
          </div>
          {balanced ? (
            <div className="badge ok">Balanced</div>
          ) : diff > 0 ? (
            <div className="badge short">{formatStake(diff, isRealMoney(game))} short</div>
          ) : diff < 0 ? (
            <div className="badge over">{formatStake(-diff, isRealMoney(game))} over</div>
          ) : (
            <div className="badge short">
              {game.players.filter((p) => p.confirmed).length} of {game.players.length}
            </div>
          )}
        </div>
        <div className="meter">
          <div style={{ width: `${pct}%`, background: balanced ? "var(--acc)" : "var(--amber)" }} />
        </div>
        {walked > 0 && <p className="t2" style={{ marginTop: 8 }}>{formatStake(walked, isRealMoney(game))} already walked with players who cashed out.</p>}
        {over.map((row) => (
          <p className="t2" key={row.id} style={{ marginTop: 8, color: "var(--amber)" }}>
            {row.counted} {row.name} counted, and the set only has {row.owned}.
          </p>
        ))}
      </div>

      {done.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          {done.map((p) => (
            <PlayerLine key={p.id} player={p} chips={chips} realMoney={isRealMoney(game)} onOpen={() => setCounting(p.id)} done />
          ))}
        </div>
      )}

      {active && (
        <div className="card active-card">
          <div className="row" style={{ minHeight: 50, background: "rgba(255,255,255,.03)" }}>
            <Avatar name={active.name} color={active.color} size={30} />
            <div className="grow">
              <div style={{ fontSize: 17, fontWeight: 700 }}>
                {active.name} <span className="t2" style={{ display: "inline", fontWeight: 500 }}>· counting…</span>
              </div>
            </div>
            <div className="money" style={{ color: balanced ? "var(--acc)" : "var(--amber)", fontWeight: 800, fontSize: 19 }} data-testid={`total-${active.name}`}>
              {formatStake(playerStackCents(active, allChips), isRealMoney(game))}
            </div>
          </div>
          <div className="pad">
            <div className="seg sm">
              <button type="button" className={active.countMode === "chips" ? "on" : ""} onClick={() => setCountMode(active.id, "chips")}>
                By chips
              </button>
              <button type="button" className={active.countMode === "weight" ? "on" : ""} onClick={() => setCountMode(active.id, "weight")}>
                By weight
              </button>
              <button type="button" className={active.countMode === "total" ? "on" : ""} onClick={() => setCountMode(active.id, "total")}>
                {isRealMoney(game) ? "By $" : "By total"}
              </button>
            </div>
          </div>
          {active.countMode === "weight" ? (
            <WeightCount
              playerId={active.id}
              weights={active.chipWeights ?? {}}
              chips={chips}
              extraIds={game.extraColorIds ?? []}
              onChange={setChipWeight}
              onAdd={revealColor}
              onRemove={hideColor}
              hidden={hidden}
              realMoney={isRealMoney(game)}
            />
          ) : active.countMode === "total" ? (
            <MoneyField className="total-field" cents={active.totalCents} label={`${active.name} chip total`} onChange={(c) => setPlayerTotal(active.id, c)} max={5000000} points={!isRealMoney(game)} />
          ) : (
            <>
              {chips.map((c) => {
                const n = active.chipCounts[c.id] ?? 0;
                const extra = (game.extraColorIds ?? []).includes(c.id);
                return (
                  <div className="row" key={c.id} style={{ minHeight: 44, padding: "4px 12px" }}>
                    <ChipFace chip={c} size={30} />
                    <div className="grow" style={{ fontSize: 15, fontWeight: 600 }}>
                      {c.name} <span style={{ color: "var(--sub)", fontWeight: 500, fontSize: 13 }}>{formatStake(c.valueCents, isRealMoney(game))}</span>
                    </div>
                    <div className="money count-sub">{formatStake(n * c.valueCents, isRealMoney(game))}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {extra && n === 0 && (
                        <button type="button" className="linkish" aria-label={`Remove ${c.name}`} onClick={() => hideColor(c.id)}>
                          Remove
                        </button>
                      )}
                      <StepButton sign="−" label={`Fewer ${c.name}`} disabled={n <= 0} onClick={() => bumpChip(active.id, c.id, -1)} />
                      <EditableCount id={c.id} name={c.name} count={n} onCommit={(next) => setChipCount(active.id, c.id, next)} />
                      <StepButton sign="+" tone="plus" label={`More ${c.name}`} onClick={() => bumpChip(active.id, c.id, 1)} />
                    </div>
                  </div>
                );
              })}
              <AddColor hidden={hidden} realMoney={isRealMoney(game)} onAdd={revealColor} />
            </>
          )}
          <div style={{ padding: "8px 12px 12px" }}>
            <button type="button" className="btn sec2" onClick={() => confirmPlayer(active.id)}>
              Done with {active.name}
            </button>
          </div>
        </div>
      )}

      {waiting.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          {waiting.map((p) => (
            <PlayerLine key={p.id} player={p} chips={chips} realMoney={isRealMoney(game)} onOpen={() => setCounting(p.id)} />
          ))}
        </div>
      )}
    </>
  );
}

function PlayerLine({
  player,
  chips,
  realMoney,
  done,
  onOpen,
}: {
  player: GamePlayer;
  chips: SnapChip[];
  realMoney: boolean;
  done?: boolean;
  onOpen: () => void;
}) {
  return (
    <div className="row" style={{ minHeight: 44 }}>
      <button type="button" onClick={onOpen} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, textAlign: "left" }}>
        <Avatar name={player.name} color={player.color} size={26} />
        <div className="grow" style={{ fontSize: 16, fontWeight: 600 }}>
          {player.name}
        </div>
      </button>
      {done ? (
        <>
          <div className="money" style={{ fontWeight: 700 }}>
            {formatStake(playerStackCents(player, chips), realMoney)}
          </div>
          <Check />
        </>
      ) : (
        <button type="button" className="t2" onClick={onOpen}>
          Not counted
        </button>
      )}
    </div>
  );
}

function WeightCount({
  playerId,
  weights,
  chips,
  extraIds,
  hidden,
  onChange,
  onAdd,
  onRemove,
  realMoney,
}: {
  playerId: string;
  weights: Record<string, number>;
  chips: SnapChip[];
  extraIds: string[];
  hidden: SnapChip[];
  realMoney: boolean;
  onChange: (playerId: string, chipId: string, cg: number) => void;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div style={{ padding: "0 4px 8px" }}>
      <p className="note">Weigh one color at a time. Tare the scale with the tray first.</p>
      {chips.map((c) => {
        const each = c.weightCg ?? 0;
        const pile = weights[c.id] ?? 0;
        const result = each > 0 ? countFromWeight(pile, each) : null;
        const extra = extraIds.includes(c.id);
        return (
          <div className="row" key={c.id} style={{ minHeight: 56, padding: "8px 8px" }}>
            <ChipFace chip={c} size={30} />
            <div className="grow">
              <div className="t1" style={{ fontSize: 16 }}>
                {c.name}
                {extra && pile === 0 && (
                  <button type="button" className="linkish" style={{ marginLeft: 8 }} aria-label={`Remove ${c.name}`} onClick={() => onRemove(c.id)}>
                    Remove
                  </button>
                )}
              </div>
              {each > 0 ? (
                <div className={result?.uncertain ? "t2" : "t2"} style={result?.uncertain ? { color: "var(--amber)" } : undefined}>
                  {pile === 0
                    ? `${formatGrams(each)} g each`
                    : result?.uncertain
                      ? `≈ ${result.count} (check)`
                      : `${result?.count ?? 0} chips`}
                </div>
              ) : (
                <div className="t2">Add a weight in Chips</div>
              )}
            </div>
            {each > 0 ? (
              <GramField
                label={`${c.name} weight in grams`}
                cg={pile}
                onChange={(cg) => onChange(playerId, c.id, cg)}
              />
            ) : null}
          </div>
        );
      })}
      <AddColor hidden={hidden} realMoney={realMoney} onAdd={onAdd} />
    </div>
  );
}

export function AddColor({ hidden, onAdd, realMoney = true }: { hidden: SnapChip[]; onAdd: (id: string) => void; realMoney?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!hidden.length) return null;
  return (
    <div style={{ padding: "4px 12px 8px" }}>
      <button type="button" className="linkish acc" data-testid="add-color" onClick={() => setOpen((value) => !value)}>
        + Add color
      </button>
      {open && (
        <div className="card" style={{ marginTop: 8 }}>
          {hidden.map((chip) => (
            <button key={chip.id} type="button" className="row" onClick={() => { onAdd(chip.id); setOpen(false); }}>
              <ChipFace chip={chip} size={28} />
              <div className="grow t1" style={{ fontSize: 16 }}>
                {chip.name} <span style={{ color: "var(--sub)", fontWeight: 500 }}>{formatStake(chip.valueCents, realMoney)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function GramField({ cg, onChange, label }: { cg: number; onChange: (cg: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <PlainInput
      className="plain-field"
      style={{ width: 96, textAlign: "right", fontWeight: 700 }}
      inputMode="decimal"
      aria-label={label}
      value={text ?? (cg ? formatGrams(cg) : "")}
      placeholder="0.00"
      onFocus={() => setText(cg ? formatGrams(cg) : "")}
      onBlur={() => setText(null)}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim() === "") {
          onChange(0);
          return;
        }
        const parsed = parseGramsToCg(e.target.value);
        if (parsed !== null) onChange(parsed);
      }}
    />
  );
}
