import { useCallback, useMemo, useState } from "react";
import {
  handoffStatus,
  handoffValue,
  handoffWarning,
  suggestHandoff,
  type HandoffSuggestion,
} from "../lib/game";
import { buyInBigBlinds, formatMoney } from "../lib/money";
import type { SnapChip } from "../types";
import { ChipFace, ConfirmReset, EditableCount, MoneyField, StepButton } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

export function useChipHandoff(chips: SnapChip[], left: Record<string, number>, initialAmount: number, bbCents: number) {
  const [amount, setAmount] = useState(initialAmount);
  const [manual, setManual] = useState(false);
  const suggestion = useMemo(() => suggestHandoff(amount, chips, left), [amount, chips, left]);
  const [counts, setCounts] = useState<Record<string, number>>(() => suggestHandoff(initialAmount, chips, left).counts);

  const applySuggestion = useCallback((next: HandoffSuggestion) => {
    setManual(false);
    setCounts(next.counts);
  }, []);

  const changeAmount = useCallback(
    (next: number) => {
      const clamped = Math.min(200000, Math.max(100, Math.trunc(next)));
      setAmount(clamped);
      if (!manual) setCounts(suggestHandoff(clamped, chips, left).counts);
    },
    [manual, chips, left],
  );

  const setCount = useCallback(
    (id: string, next: number) => {
      const cap = left[id] ?? 0;
      setManual(true);
      setCounts((prev) => ({ ...prev, [id]: Math.max(0, Math.min(cap, Math.trunc(next))) }));
    },
    [left],
  );

  const useSuggested = useCallback(() => {
    applySuggestion(suggestion);
  }, [applySuggestion, suggestion]);

  const reset = useCallback(
    (nextAmount: number) => {
      const clamped = Math.min(200000, Math.max(100, Math.trunc(nextAmount)));
      setManual(false);
      setAmount(clamped);
      setCounts(suggestHandoff(clamped, chips, left).counts);
    },
    [chips, left],
  );

  const total = handoffValue(counts, chips);
  const status = handoffStatus(total, amount);
  const differs = chips.some((chip) => (counts[chip.id] ?? 0) !== (suggestion.counts[chip.id] ?? 0));
  const boxWarning = !suggestion.exact && total !== amount ? handoffWarning(suggestion.shortNames, amount) : null;

  return {
    amount,
    bbCents,
    changeAmount,
    counts,
    setCount,
    manual,
    differs,
    useSuggested,
    reset,
    total,
    status,
    boxWarning,
    suggestion,
    left,
    chips,
  };
}

export type ChipHandoff = ReturnType<typeof useChipHandoff>;

export function HandoffEditor({
  handoff,
  amountLabel,
  caption,
}: {
  handoff: ChipHandoff;
  amountLabel: string;
  caption: string;
}) {
  const rows = [...handoff.chips].sort((a, b) => a.valueCents - b.valueCents || a.name.localeCompare(b.name));
  const blinds = buyInBigBlinds(handoff.amount, handoff.bbCents);
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <>
      <div className="row handoff-amount">
        <div className="grow t1">{amountLabel}</div>
        <MoneyField
          className="buy-field"
          cents={handoff.amount}
          label={amountLabel}
          min={100}
          max={200000}
          onChange={handoff.changeAmount}
        />
        <StepButton
          sign="−"
          label={`Lower ${amountLabel}`}
          disabled={handoff.amount <= 100}
          onClick={() => handoff.changeAmount(handoff.amount - 500)}
        />
        <StepButton
          sign="+"
          tone="plus"
          label={`Raise ${amountLabel}`}
          disabled={handoff.amount >= 200000}
          onClick={() => handoff.changeAmount(handoff.amount + 500)}
        />
        {blinds && (
          <p className="bb-note" data-testid="handoff-blinds">
            {blinds}
          </p>
        )}
      </div>
      <p className="note">{caption}</p>
      <div className="handoff-head">
        <div className={`stack-status ${handoff.status.tone}`} data-testid="handoff-status">
          {handoff.status.label}
        </div>
        {handoff.differs && (
          <button type="button" className="linkish acc" data-testid="use-suggested" onClick={() => setConfirmReset(true)}>
            Use suggested
          </button>
        )}
      </div>
      {handoff.boxWarning && (
        <p className="handoff-warn" data-testid="handoff-warn">
          {handoff.boxWarning}
        </p>
      )}
      <div className="card handoff-chips">
        {rows.map((chip) => {
          const count = handoff.counts[chip.id] ?? 0;
          const cap = handoff.left[chip.id] ?? 0;
          return (
            <div className="row stack-line" key={chip.id}>
              <ChipFace chip={chip} size={30} />
              <div className="grow">
                <div className="t1">
                  {chip.name} <span className="handoff-value">{formatMoney(chip.valueCents)}</span>
                </div>
                <div className="stack-meta">{cap} left</div>
              </div>
              <div className="stack-controls">
                <div className="stack-stepper">
                  <StepButton sign="−" label={`Fewer ${chip.name}`} disabled={count <= 0} onClick={() => handoff.setCount(chip.id, count - 1)} />
                  <EditableCount
                    id={chip.id}
                    name={chip.name}
                    count={count}
                    max={cap}
                    onCommit={(next) => handoff.setCount(chip.id, next)}
                  />
                  <StepButton
                    sign="+"
                    tone="plus"
                    label={`More ${chip.name}`}
                    disabled={count >= cap}
                    onClick={() => handoff.setCount(chip.id, count + 1)}
                  />
                </div>
                <div className="stack-presets">
                  <button
                    type="button"
                    className="stack-preset"
                    aria-label={`Set ${chip.name} to zero`}
                    disabled={count <= 0}
                    onClick={() => handoff.setCount(chip.id, 0)}
                  >
                    0
                  </button>
                  <button
                    type="button"
                    className="stack-preset"
                    aria-label={`Set ${chip.name} to max`}
                    disabled={count >= cap || cap <= 0}
                    onClick={() => handoff.setCount(chip.id, cap)}
                  >
                    Max
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {confirmReset && (
        <ConfirmReset
          title={RESET_COPY.handoff.title}
          body={RESET_COPY.handoff.body}
          confirmLabel={RESET_COPY.handoff.confirmLabel}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            handoff.useSuggested();
            setConfirmReset(false);
          }}
        />
      )}
    </>
  );
}
