import { useRef, useState } from "react";
import { categoriesOf, defaultChoices, type ImportChoices, type ImportMode, type ParsedBackup } from "../lib/backup";
import { APP_VERSION, toggleDebug } from "../debug";
import { closeSettings, commitImport, deleteRegular, eraseAll, exportBackup, readBackup, setHostName, setTapSounds, showFlash, useApp } from "../store";
import { Check, ConfirmReset, Nav, PlainInput, Sheet, Toggle } from "../ui";
import { tapSoundsOn } from "../lib/tap-sound";
import { RosterFamilies } from "./Families";

export function SettingsScreen() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ backup: ParsedBackup; choices: ImportChoices } | null>(null);
  const [erase, setErase] = useState(false);
  const [taps, setTaps] = useState(0);

  function download() {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `home-game-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="cover">
      <Nav
        title="Settings"
        right={
          <button type="button" className="navbtn" onClick={() => closeSettings()}>
            Done
          </button>
        }
      />

      <div className="sec">You</div>
      <label className="field">
        Your name
        <PlainInput className="plain-field" aria-label="Your name" value={app.settings.hostName} onChange={(e) => setHostName(e.target.value)} />
      </label>
      <p className="help">The player with this name gets the Host badge. You are always the bank, even if you don't play.</p>

      <div className="sec">Sound</div>
      <div className="card">
        <div className="row" style={{ minHeight: 52 }}>
          <div className="grow">
            <div className="t1">Tap sounds</div>
            <div className="t2">A short click when you press a button.</div>
          </div>
          <Toggle on={tapSoundsOn(app.settings.tapSounds)} label="Tap sounds" onChange={setTapSounds} />
        </div>
      </div>

      <div className="sec">Regulars</div>
      <RegularsList />

      <div className="sec">Families</div>
      <RosterFamilies families={app.rosterFamilies} roster={app.roster} />

      <div className="sec">Backup</div>
      <p className="help">Games, the roster, and chip sets live only on this phone. Export a file before you switch phones.</p>
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={download}>
          Export backup
        </button>
        <button type="button" className="btn sec2" onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <button type="button" className="linkish danger" onClick={() => setErase(true)}>
          Erase everything on this phone
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const parsed = readBackup(String(reader.result ?? ""));
            if (!parsed.ok) {
              showFlash(parsed.message);
              return;
            }
            setPending({ backup: parsed.backup, choices: defaultChoices(parsed.categories) });
          };
          reader.readAsText(file);
        }}
      />

      {pending !== null && (
        <ImportSheet
          backup={pending.backup}
          choices={pending.choices}
          onChange={(choices) => setPending({ ...pending, choices })}
          onClose={() => setPending(null)}
          onImport={() => {
            commitImport(pending.backup, pending.choices);
            setPending(null);
          }}
        />
      )}

      <button
        type="button"
        className="version"
        onClick={() => {
          const next = taps + 1;
          if (next >= 5) {
            setTaps(0);
            toggleDebug();
            return;
          }
          setTaps(next);
        }}
      >
        Home Game {APP_VERSION}
      </button>

      {erase && (
        <Sheet title="Erase everything?" onClose={() => setErase(false)}>
          <p className="note">Games, players, and chip sets are deleted from this phone.</p>
          <div className="sheet-actions">
            <button type="button" className="btn sec2" onClick={() => setErase(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "linear-gradient(180deg,#e05a52,#b33b36)" }}
              onClick={() => {
                setErase(false);
                eraseAll();
              }}
            >
              Erase
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function RegularsList() {
  const app = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const person = app.roster.find((player) => player.id === pending);
  if (app.roster.length === 0) return <p className="help">Names you add to a game are saved here as Regulars.</p>;
  return (
    <>
      <p className="help">Saved names you can add again next game. Removing one does not change past games.</p>
      <div className="card">
        {app.roster.map((player) => (
          <div className="row" key={player.id}>
            <div className="grow t1">{player.name}</div>
            <button type="button" className="linkish danger" onClick={() => setPending(player.id)}>
              Delete
            </button>
          </div>
        ))}
      </div>
      {person && (
        <ConfirmReset
          title={`Remove ${person.name}?`}
          body={`${person.name} leaves Regulars and any family. Past games keep the name, and a game in progress keeps them at the table.`}
          confirmLabel="Remove"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            deleteRegular(person.id);
            setPending(null);
          }}
        />
      )}
    </>
  );
}

function ImportSheet({
  backup,
  choices,
  onChange,
  onClose,
  onImport,
}: {
  backup: ParsedBackup;
  choices: ImportChoices;
  onChange: (choices: ImportChoices) => void;
  onClose: () => void;
  onImport: () => void;
}) {
  const categories = categoriesOf(backup);
  const anyOn = categories.some((category) => category.available && choices[category.id].on);
  return (
    <Sheet title="Import backup" onClose={onClose}>
      <p className="note">Merge keeps what's on this phone and adds the file, matching by id. Replace uses only the file for that part.</p>
      {categories.map((category) => {
        const choice = choices[category.id];
        return (
          <div key={category.id} style={{ padding: "8px 0", opacity: category.available ? 1 : 0.45 }}>
            <button
              type="button"
              className="row"
              role="checkbox"
              aria-checked={category.available && choice.on}
              disabled={!category.available}
              onClick={() => onChange({ ...choices, [category.id]: { ...choice, on: !choice.on } })}
              style={{ width: "100%", minHeight: 44, textAlign: "left" }}
            >
              <span className="circle" aria-hidden style={choice.on && category.available ? { borderColor: "transparent" } : undefined}>
                {choice.on && category.available && <Check size={28} />}
              </span>
              <span className="grow">
                <span className="t1" style={{ display: "block" }}>{category.label}</span>
                <span className="t2">{category.detail}</span>
              </span>
            </button>
            {category.available && choice.on && (
              <div className="seg sm" style={{ margin: "4px 0 0 40px" }}>
                {(["merge", "replace"] as ImportMode[]).map((mode) => (
                  <button key={mode} type="button" className={choice.mode === mode ? "on" : ""} onClick={() => onChange({ ...choices, [category.id]: { ...choice, mode } })}>
                    {mode === "merge" ? "Merge" : "Replace"}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="sheet-actions">
        <button type="button" className="btn sec2" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn" data-testid="confirm-import" disabled={!anyOn} onClick={onImport}>
          Import
        </button>
      </div>
    </Sheet>
  );
}
