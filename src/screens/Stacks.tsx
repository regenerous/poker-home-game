import { useEffect } from "react";
import { valueCents } from "../lib/chips";
import { formatMoney } from "../lib/money";
import { buildStack, chipsShort, stackValue, type StackChip } from "../lib/stacks";
import { activeSet, goToStep, resetStack, setBuyIn, startGame, syncStack, tweakStack, updateChip, useApp } from "../store";
import { Check, ChipFace, Disc, Nav, StepButton, Stepper } from "../ui";

export function StacksScreen() {
  const app = useApp();
  const set = activeSet(app);
  const players = app.game.players.length;
  const chips = toStack(set);
  const key = JSON.stringify({
    buy: app.game.buyInCents,
    n: players,
    unit: set.unit,
    chips: set.chips.map((c) => [c.id, c.label, c.owned, c.included]),
  });

  useEffect(() => {
    syncStack();
  }, [key]);

  const plan = buildStack(app.game.buyInCents, players, chips);
  const counts = app.game.stack ?? {};
  const total = stackValue(counts, chips);
  const shown = chips
    .filter((c) => c.included || (counts[c.id] ?? 0) > 0)
    .sort((a, b) => a.valueCents - b.valueCents);
  const short = chipsShort(counts, chips, players);
  const exact = total === app.game.buyInCents && short.length === 0 && players >= 2;
  const chipCount = shown.reduce((s, c) => s + (counts[c.id] ?? 0), 0);
  const excluded = set.chips.filter((c) => !c.included).map((c) => c.name);
  const stay =
    excluded.length === 0
      ? ""
      : ` · ${excluded.join(" and ")} ${excluded.length === 1 ? "stays" : "stay"} in the box`;
  const reserveNote = plan.ok && plan.reservePerPlayer === 0 ? " · no rebuy reserve" : "";
  const custom = plan.ok && shown.some((c) => (counts[c.id] ?? 0) !== (plan.counts[c.id] ?? 0));

  return (
    <>
      <Nav title="Starting Stacks" />
      <Stepper step={2} onBack={(n) => n === 1 && goToStep("setup")} />

      {!plan.ok ? (
        <>
          <div className="banner warn">
            <div className="warn-dot">!</div>
            <div>
              <div>Can&apos;t make {formatMoney(app.game.buyInCents)} exactly</div>
              <div className="t2" style={{ fontWeight: 600, color: "#ffe3a8" }}>
                {plan.maxCents > 0
                  ? `The most you can deal is ${formatMoney(plan.maxCents)}. ${plan.suggestion}`
                  : plan.suggestion}
              </div>
            </div>
          </div>
          <div className="sheet-actions" style={{ marginTop: 16 }}>
            {plan.includeChipId && (
              <button type="button" className="btn" onClick={() => updateChip(plan.includeChipId!, { included: true })}>
                Include {chips.find((c) => c.id === plan.includeChipId)?.name}
              </button>
            )}
            {plan.maxCents > 0 && plan.maxCents < app.game.buyInCents && (
              <button type="button" className="btn sec2" onClick={() => setBuyIn(plan.maxCents)}>
                Use {formatMoney(plan.maxCents)} buy-in
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="card stack-card">
            <div className="stack-head">
              <div className={exact ? "money stack-amt" : "money stack-amt"} style={exact ? undefined : { color: "var(--amber)" }}>
                {formatMoney(total)} <span>per player</span>
              </div>
              <div className="t2" style={{ fontSize: 12.5 }}>
                {total === app.game.buyInCents
                  ? `${chipCount} chips · small chips first${stay}${reserveNote}`
                  : `${formatMoney(Math.abs(app.game.buyInCents - total))} ${total < app.game.buyInCents ? "short" : "over"} of ${formatMoney(app.game.buyInCents)} · small chips first`}
              </div>
            </div>
            <div className="stack-chart">
              {shown.map((c) => {
                const n = counts[c.id] ?? 0;
                const visual = Math.min(n, 18);
                return (
                  <div className="stack-col" key={c.id}>
                    <div className="stack-bars">
                      <div className="stack-pile">
                        {Array.from({ length: visual }, (_, i) => (
                          <Disc key={i} rim={c.rim} stripe={c.stripe} width={Math.min(42, Math.floor(300 / Math.max(shown.length, 1)))} />
                        ))}
                      </div>
                    </div>
                    <div className="stack-x" data-testid={`stack-${c.id}`}>
                      ×{n}
                    </div>
                    <div className="stack-name">{c.name}</div>
                    <div className="stack-step">
                      <StepButton large sign="−" tone="idle" label={`Fewer ${c.name}`} onClick={() => tweakStack(c.id, -1)} />
                      <StepButton large sign="+" tone="plus" label={`More ${c.name}`} onClick={() => tweakStack(c.id, 1)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {exact ? (
            <div className="banner good">
              <Check />
              <div>Enough chips for all {players} players</div>
            </div>
          ) : (
            <div className="banner warn">
              <div className="warn-dot">!</div>
              <div>
                {short.length
                  ? `Not enough ${short.map((c) => c.name).join(", ")} for ${players} players`
                  : players < 2
                    ? "Add at least 2 players"
                    : `Stack is ${formatMoney(Math.abs(app.game.buyInCents - total))} ${total < app.game.buyInCents ? "short of" : "over"} the buy-in`}
              </div>
            </div>
          )}

          {custom && (
            <div style={{ textAlign: "center" }}>
              <button type="button" className="linkish acc" onClick={() => resetStack()}>
                Use suggested stack
              </button>
            </div>
          )}

          <div className="card">
            {shown
              .filter((c) => (counts[c.id] ?? 0) > 0)
              .map((c) => {
                const n = counts[c.id] ?? 0;
                const used = n * players;
                const left = c.owned - used;
                return (
                  <div className="row" key={c.id} style={{ minHeight: 48, padding: "6px 14px" }}>
                    <ChipFace chip={{ ...c, label: c.label }} size={30} />
                    <div className="grow">
                      <div style={{ fontSize: 15, fontWeight: 600 }}>
                        {c.name} <span style={{ color: "var(--sub)", fontWeight: 500 }}>{formatMoney(c.valueCents)}</span>
                      </div>
                      <div className="t2" style={{ fontSize: 12, marginTop: 0 }}>
                        {n} each = {formatMoney(n * c.valueCents)}
                      </div>
                    </div>
                    <div className="inv-right">
                      <div className="money" style={{ fontSize: 14, fontWeight: 700 }}>
                        {used} of {c.owned}
                      </div>
                      <div className={left < 0 ? "t2 left-bad" : "t2 left-good"} style={{ fontSize: 11.5 }}>
                        {left >= 0 ? `${left} left` : `need ${-left} more`}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="dock">
            <button type="button" className="btn" data-testid="start" disabled={!exact} onClick={() => startGame()}>
              Start Game
            </button>
          </div>
        </>
      )}
    </>
  );
}

function toStack(set: ReturnType<typeof activeSet>): (StackChip & { rim: string; stripe: string; ink: string })[] {
  return set.chips.map((c) => ({
    id: c.id,
    name: c.name,
    label: c.label,
    valueCents: valueCents(c.label, set.unit),
    owned: c.owned,
    included: c.included,
    rim: c.rim,
    stripe: c.stripe,
    ink: c.ink,
  }));
}
