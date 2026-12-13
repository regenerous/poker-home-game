import { useState } from "react";
import { cashedOutCents, countedOnTable, isCashedOut, playerStackCents, tableTargetCents } from "../lib/game";
import { formatMoney } from "../lib/money";
import { countFromWeight, formatGrams, parseGramsToCg } from "../lib/weight";
import {
  bumpChip,
  confirmPlayer,
  goToStep,
  openSettle,
  setCountMode,
  setCounting,
  setChipWeight,
  setPlayerTotal,
  useApp,
} from "../store";
import type { GamePlayer, SnapChip } from "../types";
import { Avatar, Check, ChipFace, MoneyField, Nav, PlainInput, StepButton, Stepper } from "../ui";

export function CountScreen() {
  const app = useApp();
  const { game } = app;
  const chips = (game.chips ?? []).filter((c) => c.included).sort((a, b) => a.valueCents - b.valueCents);
  const playing = game.players.filter((p) => !isCashedOut(p));
  const pot = tableTargetCents(game, game.chips ?? []);
  const counted = countedOnTable(game, game.chips ?? []);
  const walked = cashedOutCents(game, game.chips ?? []);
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
            Settle
          </button>
        }
      />
      <Stepper step={4} onBack={(n) => n === 3 && goToStep("live")} />

      <div className={balanced ? "card count-card ok" : "card count-card short"}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div>
            <div className="kicker" style={{ fontSize: 11.5 }}>
              Chips counted / still on the table
            </div>
            <div className="money" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }} data-testid="counted">
              {formatMoney(counted)} <span style={{ color: "var(--sub)", fontSize: 16, fontWeight: 600 }}>/ {formatMoney(pot)}</span>
            </div>
          </div>
          {balanced ? (
            <div className="badge ok">Balanced</div>
          ) : diff > 0 ? (
            <div className="badge short">{formatMoney(diff)} short</div>
          ) : diff < 0 ? (
            <div className="badge over">{formatMoney(-diff)} over</div>
          ) : (
            <div className="badge short">
              {game.players.filter((p) => p.confirmed).length} of {game.players.length}
            </div>
          )}
        </div>
        <div className="meter">
          <div style={{ width: `${pct}%`, background: balanced ? "var(--acc)" : "var(--amber)" }} />
        </div>
        {walked > 0 && <p className="t2" style={{ marginTop: 8 }}>{formatMoney(walked)} already walked with players who cashed out.</p>}
      </div>

      {done.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          {done.map((p) => (
            <PlayerLine key={p.id} player={p} chips={chips} onOpen={() => setCounting(p.id)} done />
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
              {formatMoney(playerStackCents(active, chips))}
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
                By $
              </button>
            </div>
          </div>
          {active.countMode === "weight" ? (
            <WeightCount playerId={active.id} weights={active.chipWeights ?? {}} chips={chips} onChange={setChipWeight} />
          ) : active.countMode === "total" ? (
            <MoneyField className="total-field" cents={active.totalCents} label={`${active.name} chip total`} onChange={(c) => setPlayerTotal(active.id, c)} max={5000000} />
          ) : (
            chips.map((c) => {
              const n = active.chipCounts[c.id] ?? 0;
              return (
                <div className="row" key={c.id} style={{ minHeight: 44, padding: "4px 12px" }}>
                  <ChipFace chip={c} size={30} />
                  <div className="grow" style={{ fontSize: 15, fontWeight: 600 }}>
                    {c.name} <span style={{ color: "var(--sub)", fontWeight: 500, fontSize: 13 }}>{formatMoney(c.valueCents)}</span>
                  </div>
                  <div className="money count-sub">{formatMoney(n * c.valueCents)}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <StepButton sign="−" label={`Fewer ${c.name}`} onClick={() => bumpChip(active.id, c.id, -1)} />
                    <div className="money" style={{ width: 28, textAlign: "center", fontSize: 18, fontWeight: 800 }}>
                      {n}
                    </div>
                    <StepButton sign="+" tone="plus" label={`More ${c.name}`} onClick={() => bumpChip(active.id, c.id, 1)} />
                  </div>
                </div>
              );
            })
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
            <PlayerLine key={p.id} player={p} chips={chips} onOpen={() => setCounting(p.id)} />
          ))}
        </div>
      )}
    </>
  );
}

function PlayerLine({
  player,
  chips,
  done,
  onOpen,
}: {
  player: GamePlayer;
  chips: SnapChip[];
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
            {formatMoney(playerStackCents(player, chips))}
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
  onChange,
}: {
  playerId: string;
  weights: Record<string, number>;
  chips: SnapChip[];
  onChange: (playerId: string, chipId: string, cg: number) => void;
}) {
  return (
    <div style={{ padding: "0 4px 8px" }}>
      <p className="note">Weigh one color at a time. Tare the scale with the tray first.</p>
      {chips.map((c) => {
        const each = c.weightCg ?? 0;
        const pile = weights[c.id] ?? 0;
        const result = each > 0 ? countFromWeight(pile, each) : null;
        return (
          <div className="row" key={c.id} style={{ minHeight: 56, padding: "8px 8px" }}>
            <ChipFace chip={c} size={30} />
            <div className="grow">
              <div className="t1" style={{ fontSize: 16 }}>
                {c.name}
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
