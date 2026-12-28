import { useEffect, useRef, useState } from "react";
import { valueCents } from "../lib/chips";
import { formatStake, isRealMoney } from "../lib/money";
import { buildStack, chipsShort, maxPerPlayer, parseStackCount, stackMoneyStatus, stackValue, type StackChip } from "../lib/stacks";
import { activeSet, goToStep, resetStack, setBuyIn, setStackCount, startGame, syncStack, tweakStack, updateChip, useApp } from "../store";
import { Check, ChipFace, ConfirmReset, Disc, Nav, PlainInput, StepButton, Stepper } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

export function StacksScreen() {
  const [confirmReset, setConfirmReset] = useState(false);
  const app = useApp();
  const realMoney = isRealMoney(app.game);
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
  const money = stackMoneyStatus(total, app.game.buyInCents);
  const pinRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const scroller = pinRef.current?.closest(".scroll");
    if (!scroller) return;
    const onScroll = () => setStuck(scroller.scrollTop > 8);
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [plan.ok]);

  return (
    <>
      <Nav title="Starting Stacks" />
      <Stepper step={2} onBack={(n) => n === 1 && goToStep("setup")} />

      {!plan.ok ? (
        <>
          <div className="banner warn">
            <div className="warn-dot">!</div>
            <div>
              <div>Can&apos;t make {formatStake(app.game.buyInCents, realMoney)} exactly</div>
              <div className="t2" style={{ fontWeight: 600, color: "#ffe3a8" }}>
                {plan.maxCents > 0
                  ? `The most you can deal is ${formatStake(plan.maxCents, realMoney)}. ${plan.suggestion}`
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
                Use {formatStake(plan.maxCents, realMoney)} buy-in
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className={`stack-pin${stuck ? " is-stuck" : ""}`} ref={pinRef} data-testid="stack-pin">
            <div className="stack-pin-row">
              <div className="money stack-amt" data-testid="stack-total">
                {formatStake(total, realMoney)} <span>per player</span>
              </div>
              <div className={`stack-status ${money.tone}`} data-testid="stack-status">
                {money.label}
              </div>
            </div>
            <div className="stack-dots" data-testid="stack-dots">
              {shown.map((c) => (
                <span className="stack-dot" key={c.id}>
                  <i style={{ background: c.rim, boxShadow: `inset 0 0 0 2px ${c.stripe}` }} />
                  ×{counts[c.id] ?? 0}
                </span>
              ))}
            </div>
          </div>
          <div className="stack-chart-card">
            <div className="t2 stack-head" style={{ fontSize: 12.5 }}>
              {chipCount} chips · small chips first{stay}{reserveNote}
            </div>
            <div className="stack-chart" data-testid="stack-chart">
              {shown.map((c) => {
                const n = counts[c.id] ?? 0;
                const visual = Math.min(n, 18);
                return (
                  <div className="stack-col" key={c.id}>
                    <div className="stack-bars">
                      <div className="stack-pile">
                        {Array.from({ length: visual }, (_, i) => (
                          <Disc key={i} rim={c.rim} stripe={c.stripe} />
                        ))}
                      </div>
                    </div>
                    <div className="stack-x" data-testid={`stack-${c.id}`}>
                      ×{n}
                    </div>
                    <div className="stack-name">{c.name}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {short.length > 0 ? (
            <div className="banner warn">
              <div className="warn-dot">!</div>
              <div>Not enough {short.map((c) => c.name).join(", ")} for {players} players</div>
            </div>
          ) : players < 2 ? (
            <div className="banner warn">
              <div className="warn-dot">!</div>
              <div>Add at least 2 players</div>
            </div>
          ) : exact ? (
            <div className="banner good">
              <Check />
              <div>Enough chips for all {players} players</div>
            </div>
          ) : null}

          {custom && (
            <div style={{ textAlign: "center" }}>
              <button type="button" className="linkish acc" onClick={() => setConfirmReset(true)}>
                Use suggested stack
              </button>
            </div>
          )}

          <div className="card">
            {[...chips]
              .sort((a, b) => a.valueCents - b.valueCents || a.name.localeCompare(b.name))
              .map((c) => {
                const n = counts[c.id] ?? 0;
                const used = n * players;
                const left = c.owned - used;
                const cap = maxPerPlayer(c.owned, players);
                return (
                  <div className="row stack-line" key={c.id}>
                    <ChipFace chip={{ ...c, label: c.label }} size={30} />
                    <div className="grow">
                      <div className="t1">
                        {c.name} <span style={{ color: "var(--sub)", fontWeight: 500 }}>{formatStake(c.valueCents, realMoney)}</span>
                      </div>
                      <div className="stack-meta">
                        {n} each = {formatStake(n * c.valueCents, realMoney)}
                      </div>
                      <div className={left < 0 ? "stack-meta left-bad" : "stack-meta"}>
                        {used} of {c.owned}
                        {left >= 0 ? ` · ${left} left` : ` · need ${-left} more`}
                      </div>
                    </div>
                    <div className="stack-controls">
                      <div className="stack-stepper">
                        <StepButton sign="−" label={`Fewer ${c.name}`} disabled={n <= 0} onClick={() => tweakStack(c.id, -1)} />
                        <CountField id={c.id} name={c.name} count={n} cap={cap} onCommit={(next) => setStackCount(c.id, next)} />
                        <StepButton sign="+" tone="plus" label={`More ${c.name}`} disabled={n >= cap} onClick={() => tweakStack(c.id, 1)} />
                      </div>
                      <div className="stack-presets">
                        <button type="button" className="stack-preset" aria-label={`Set ${c.name} to zero`} disabled={n <= 0} onClick={() => setStackCount(c.id, 0)}>
                          0
                        </button>
                        <button type="button" className="stack-preset" aria-label={`Set ${c.name} to max`} disabled={n >= cap} onClick={() => setStackCount(c.id, cap)}>
                          Max
                        </button>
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
      {confirmReset && (
        <ConfirmReset
          title={RESET_COPY.stack.title}
          body={RESET_COPY.stack.body}
          confirmLabel={RESET_COPY.stack.confirmLabel}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            resetStack();
            setConfirmReset(false);
          }}
        />
      )}
    </>
  );
}

function CountField({
  id,
  name,
  count,
  cap,
  onCommit,
}: {
  id: string;
  name: string;
  count: number;
  cap: number;
  onCommit: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(count));
  if (!editing) {
    return (
      <button type="button" className="stack-count" data-testid={`count-${id}`} aria-label={`Edit ${name} count`} onClick={() => {
        setDraft(String(count));
        setEditing(true);
      }}>
        {count}
      </button>
    );
  }
  return (
    <PlainInput
      className="stack-count stack-count-input"
      data-testid={`count-${id}`}
      aria-label={`Edit ${name} count`}
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="done"
      autoFocus
      value={draft}
      onChange={(e) => {
        const next = e.target.value.replace(/[^\d]/g, "");
        setDraft(next);
        if (/^\d+$/.test(next)) onCommit(parseStackCount(next, count, cap));
      }}
      onBlur={() => {
        onCommit(parseStackCount(draft, count, cap));
        setEditing(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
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
