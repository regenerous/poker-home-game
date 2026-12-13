import { useRef, useState } from "react";
import { APP_VERSION, toggleDebug } from "../debug";
import { closeSettings, eraseAll, exportBackup, importBackup, setHostName, useApp } from "../store";
import { Nav, PlainInput, Sheet } from "../ui";

export function SettingsScreen() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<string | null>(null);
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
          reader.onload = () => setPending(String(reader.result ?? ""));
          reader.readAsText(file);
        }}
      />

      {pending !== null && (
        <Sheet title="Replace what's on this phone?" onClose={() => setPending(null)}>
          <p className="note">Games, the roster, and chip sets are replaced.</p>
          <div className="sheet-actions">
            <button type="button" className="btn sec2" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                importBackup(pending);
                setPending(null);
              }}
            >
              Import
            </button>
          </div>
        </Sheet>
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
