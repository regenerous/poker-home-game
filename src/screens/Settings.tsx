import { useRef, useState } from "react";
import { BUILT_IN_PROXY_URL, PHOTO_TIPS, PRICING_URL, VISION_MODELS, effectivePhotoProxy, resolveCountEndpoint, resolveVisionModel } from "../lib/vision";
import { closeSettings, eraseAll, exportBackup, importBackup, setApiKey, setHostName, setPhotoProxyUrl, setVisionModel, useApp } from "../store";
import { Nav, PlainInput, Sheet } from "../ui";

export function SettingsScreen() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showKey, setShowKey] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [erase, setErase] = useState(false);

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

      <div className="sec">Photo counting</div>
      <label className="field">
        Photo proxy URL
        <PlainInput
          className="plain-field"
          aria-label="Photo proxy URL"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={BUILT_IN_PROXY_URL || "https://….workers.dev/count-chips"}
          value={app.settings.photoProxyUrl || BUILT_IN_PROXY_URL}
          onChange={(e) => {
            const next = e.target.value.trim() === BUILT_IN_PROXY_URL ? "" : e.target.value;
            setPhotoProxyUrl(next);
          }}
        />
      </label>
      <p className="help">
        {resolveCountEndpoint(effectivePhotoProxy(app.settings.photoProxyUrl))
          ? "Photo counts are sent here. The address is filled in from this build, so you can leave it. The xAI key below stays on this phone and is sent only as a header."
          : "Add the photo proxy URL. Photo counting needs the Cloudflare worker, and it isn't set."}
      </p>
      <label className="field">
        xAI API key
        <span className="keyrow">
          <PlainInput
            className="plain-field"
            aria-label="xAI API key"
            type={showKey ? "text" : "password"}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Paste your key"
            value={app.settings.apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <button type="button" className="showkey" onClick={() => setShowKey((v) => !v)}>
            {showKey ? "Hide" : "Show"}
          </button>
        </span>
      </label>
      <p className="help">
        The key stays in this phone's storage and is not part of a backup. Each photo is posted to the proxy with this key in a header. The proxy forwards it to xAI and does not store it. Get a key at console.x.ai.
      </p>
      <label className="field">
        Counting model
        <select
          className="plain-field"
          aria-label="Counting model"
          value={resolveVisionModel(app.settings.visionModel)}
          onChange={(e) => setVisionModel(e.target.value)}
        >
          {VISION_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · ${m.inputPerMillion.toFixed(2)} in / ${m.outputPerMillion.toFixed(2)} out
            </option>
          ))}
        </select>
      </label>
      <p className="help">
        Grok 4.3 is the cheapest model that can see a photo. Prices are per 1M tokens.{" "}
        <a href={PRICING_URL} target="_blank" rel="noreferrer" style={{ color: "var(--acc)" }}>
          xAI pricing
        </a>
        .
      </p>
      <ul className="tips">
        {PHOTO_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>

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
          <p className="note">Games, the roster, and chip sets are replaced. Your API key stays.</p>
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

      {erase && (
        <Sheet title="Erase everything?" onClose={() => setErase(false)}>
          <p className="note">Games, players, chip sets, and the API key are deleted from this phone.</p>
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
