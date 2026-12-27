import { useState } from "react";
import { COLOR_PRESETS, sortedChips, styleFromRim, valueCents, type Chip } from "../lib/chips";
import { formatMoney } from "../lib/money";
import { activeSet, addChip, deleteChip, deleteSet, duplicateSet, renameSet, selectSet, setUnit, updateChip, useApp } from "../store";
import { calibrateWeightCg, formatGrams, parseGramsToCg } from "../lib/weight";
import { ChipFace, ConfirmReset, Nav, PlainInput, Sheet, Toggle } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

export function ChipsScreen() {
  const app = useApp();
  const set = activeSet(app);
  const chips = sortedChips(set.chips, set.unit);
  const [selectedId, setSelectedId] = useState<string>("green");
  const [setsOpen, setSetsOpen] = useState(false);
  const [confirmSet, setConfirmSet] = useState(false);
  const [confirmChip, setConfirmChip] = useState(false);
  const selected = chips.find((c) => c.id === selectedId) ?? chips[0];
  const live = app.game.step === "live" || app.game.step === "count" || app.game.step === "settle";

  return (
    <>
      <Nav
        title="Chip Set"
        right={
          <button
            type="button"
            className="navbtn"
            onClick={() => {
              const id = addChip();
              setSelectedId(id);
            }}
          >
            + Add
          </button>
        }
      />
      <div className="seg" style={{ margin: "8px 0" }}>
        <button type="button" className={set.unit === "dollars" ? "on" : ""} onClick={() => setUnit("dollars")}>
          Dollars
        </button>
        <button type="button" className={set.unit === "cents" ? "on" : ""} onClick={() => setUnit("cents")}>
          Cents
        </button>
      </div>
      <p className="note">
        {set.unit === "cents" ? (
          <>
            Cents: printed <b>25</b> = <b>$0.25</b>, <b>100</b> = <b>$1.00</b>. Sorted low → high automatically.
          </>
        ) : (
          <>
            Dollars: printed <b>1</b> = <b>$1.00</b>, <b>5</b> = <b>$5.00</b>. Sorted low → high automatically.
          </>
        )}
      </p>
      <button type="button" className="linkish acc" onClick={() => setSetsOpen(true)} style={{ margin: "0 4px 8px", padding: 0 }}>
        {set.name} ▾
      </button>
      {live && <p className="note">This set is for the next game. Tonight keeps the chips it started with.</p>}

      <div className="sec" style={{ marginTop: 2 }}>
        <span>Chips</span>
        <b className="quiet">Use in stacks</b>
      </div>
      <div className="card">
        {chips.map((c) => (
          <div
            key={c.id}
            className={selected?.id === c.id ? "row selected" : "row"}
            style={{ minHeight: 56 }}
            onClick={() => setSelectedId(c.id)}
          >
            <ChipFace chip={c} size={40} dim={!c.included} />
            <div className={c.included ? "grow" : "grow dimmed"}>
              <div className="t1" style={{ fontSize: 16 }}>
                {c.name} <span style={{ color: "var(--sub)", fontWeight: 500 }}>· printed {c.label}</span>
              </div>
              <div className="t2 chip-value">{formatMoney(valueCents(c.label, set.unit))} each</div>
            </div>
            <div className={c.included ? "" : "dimmed"} style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>×{c.owned}</div>
              <div className="t2" style={{ fontSize: 11 }}>
                owned
              </div>
            </div>
            <Toggle on={c.included} label={`Use ${c.name} in stacks`} onChange={() => updateChip(c.id, { included: !c.included })} />
          </div>
        ))}
      </div>

      {selected && <ColorCard chip={selected} onChange={(partial) => updateChip(selected.id, partial)} onDelete={() => setConfirmChip(true)} />}

      {setsOpen && (
        <Sheet title="Chip sets" onClose={() => setSetsOpen(false)}>
          <label className="field">
            Name
            <input className="plain-field" value={set.name} aria-label="Chip set name" onChange={(e) => renameSet(e.target.value)} />
          </label>
          <div className="card">
            {app.sets.map((s) => (
              <button key={s.id} type="button" className="row" onClick={() => selectSet(s.id)}>
                <div className="grow t1">{s.name}</div>
                {s.id === set.id && <span className="pill cash">In use</span>}
              </button>
            ))}
          </div>
          <div className="sheet-actions">
            <button type="button" className="btn sec2" onClick={() => duplicateSet()}>
              Duplicate this set
            </button>
            <button
              type="button"
              className="linkish danger"
              onClick={() => setConfirmSet(true)}
            >
              Delete {set.name}
            </button>
          </div>
        </Sheet>
      )}
      {confirmSet && (
        <ConfirmReset
          title={RESET_COPY.chipSet.title}
          body={RESET_COPY.chipSet.body}
          confirmLabel={RESET_COPY.chipSet.confirmLabel}
          onCancel={() => setConfirmSet(false)}
          onConfirm={() => {
            deleteSet(set.id);
            setConfirmSet(false);
            setSetsOpen(false);
          }}
        />
      )}
      {confirmChip && selected && (
        <ConfirmReset
          title={RESET_COPY.chip.title}
          body={`${RESET_COPY.chip.body} ${selected.name} will be removed.`}
          confirmLabel={RESET_COPY.chip.confirmLabel}
          onCancel={() => setConfirmChip(false)}
          onConfirm={() => {
            deleteChip(selected.id);
            setConfirmChip(false);
          }}
        />
      )}
    </>
  );
}

function ColorCard({ chip, onChange, onDelete }: { chip: Chip; onChange: (partial: Partial<Chip>) => void; onDelete: () => void }) {
  const presetHit = COLOR_PRESETS.find((p) => p.rim.toLowerCase() === chip.rim.toLowerCase());
  return (
    <div className="card color-card">
      <h2>
        <span>{chip.name} chip color</span>
        <label className="custom-link">
          Custom…
          <input className="color-input" type="color" value={toColorInput(chip.rim)} aria-label="Custom color" onChange={(e) => onChange(styleFromRim(e.target.value))} />
        </label>
      </h2>
      <div className="swatches">
        {COLOR_PRESETS.map((p) => (
          <button
            key={p.rim}
            type="button"
            className={presetHit?.rim === p.rim ? "swatch on" : "swatch"}
            style={{ background: p.rim }}
            aria-label={`Color ${p.rim}`}
            onClick={() => onChange(p)}
          />
        ))}
        <label className={presetHit ? "swatch rainbow" : "swatch rainbow on"} aria-label="Custom color">
          <input
            className="color-input"
            type="color"
            value={toColorInput(chip.rim)}
            onChange={(e) => onChange(styleFromRim(e.target.value))}
          />
        </label>
      </div>
      <div className="editgrid">
        <label>
          Name
          <input className="plain-field" value={chip.name} aria-label="Chip name" onChange={(e) => onChange({ name: e.target.value.slice(0, 16) })} />
        </label>
        <label>
          Printed
          <input
            className="plain-field"
            inputMode="numeric"
            aria-label="Printed number"
            value={String(chip.label)}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/[^\d]/g, ""));
              if (Number.isInteger(n) && n >= 1 && n <= 100000) onChange({ label: n });
            }}
          />
        </label>
        <label>
          Owned
          <input
            className="plain-field"
            inputMode="numeric"
            aria-label="Quantity owned"
            value={String(chip.owned)}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/[^\d]/g, ""));
              if (Number.isInteger(n) && n >= 0 && n <= 5000) onChange({ owned: n });
            }}
          />
        </label>
      </div>
      <WeightEditor chip={chip} onChange={onChange} />
      <div style={{ textAlign: "right", marginTop: 8 }}>
        <button type="button" className="linkish danger" onClick={onDelete}>
          Delete chip
        </button>
      </div>
    </div>
  );
}

function WeightEditor({ chip, onChange }: { chip: Chip; onChange: (partial: Partial<Chip>) => void }) {
  const [pile, setPile] = useState("20");
  const [total, setTotal] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const each = chip.weightCg ? formatGrams(chip.weightCg) : "";
  return (
    <div style={{ marginTop: 16 }}>
      <label>
        Weight per chip
        <PlainInput
          className="plain-field"
          inputMode="decimal"
          aria-label={`Weight per ${chip.name} chip in grams`}
          placeholder="13.50"
          value={draft ?? each}
          onFocus={() => setDraft(each)}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value);
            if (e.target.value.trim() === "") {
              onChange({ weightCg: null });
              return;
            }
            const cg = parseGramsToCg(e.target.value);
            if (cg !== null && cg > 0) onChange({ weightCg: cg });
          }}
        />
      </label>
      <p className="help">Grams, to 0.01 g. Weigh a pile, not a single chip.</p>
      <div className="editgrid">
        <label>
          Chips on scale
          <PlainInput className="plain-field" inputMode="numeric" aria-label="Chips on the scale" value={pile} onChange={(e) => setPile(e.target.value.replace(/[^\d]/g, ""))} />
        </label>
        <label>
          Total grams
          <PlainInput className="plain-field" inputMode="decimal" aria-label="Total weight in grams" placeholder="270.00" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className="btn sec2"
        style={{ marginTop: 8 }}
        onClick={() => {
          const n = Number(pile);
          const grams = parseGramsToCg(total);
          const cg = grams === null ? null : calibrateWeightCg(n, grams);
          if (cg) onChange({ weightCg: cg });
        }}
      >
        Calibrate
      </button>
    </div>
  );
}

function toColorInput(rim: string): string {
  return /^#[0-9a-f]{6}$/i.test(rim) ? rim : "#0f5a52";
}
