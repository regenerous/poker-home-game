import { useRef, useState } from "react";
import { countedCents, playerStackCents, potCents } from "../lib/game";
import { formatMoney } from "../lib/money";
import { MISSING_PROXY_MESSAGE, PHOTO_TIPS, VisionError, countChipsFromPhoto, downscaleImage, effectivePhotoProxy, resolveCountEndpoint } from "../lib/vision";
import {
  bumpChip,
  confirmPlayer,
  goToStep,
  openSettle,
  openSettings,
  setCountMode,
  setCounting,
  setPlayerTotal,
  applyPhotoCounts,
  useApp,
} from "../store";
import type { GamePlayer, SnapChip } from "../types";
import { Avatar, Check, ChipFace, IconCamera, MoneyField, Nav, Sheet, StepButton, Stepper } from "../ui";

type Phase =
  | { name: "tips"; playerId: string }
  | { name: "loading"; playerId: string }
  | { name: "review"; playerId: string; counts: Record<string, number>; notes: string }
  | { name: "error"; playerId: string; message: string };

export function CountScreen() {
  const app = useApp();
  const { game } = app;
  const chips = (game.chips ?? []).filter((c) => c.included).sort((a, b) => a.valueCents - b.valueCents);
  const pot = potCents(game);
  const counted = countedCents(game, chips);
  const diff = pot - counted;
  const allDone = game.players.length > 0 && game.players.every((p) => p.confirmed);
  const balanced = allDone && diff === 0;
  const active =
    game.players.find((p) => p.id === game.countingId && !p.confirmed) ?? game.players.find((p) => !p.confirmed) ?? null;
  const done = game.players.filter((p) => p.confirmed);
  const waiting = game.players.filter((p) => !p.confirmed && p.id !== active?.id);
  const [phase, setPhase] = useState<Phase | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pct = pot > 0 ? Math.min(100, Math.max(0, (counted / pot) * 100)) : 0;

  function openCamera(playerId: string) {
    setCounting(playerId);
    setPhase({ name: "tips", playerId });
  }

  async function onFile(file: File | undefined) {
    if (!file || !phase) return;
    const playerId = phase.playerId;
    setPhase({ name: "loading", playerId });
    try {
      const dataUrl = await downscaleImage(file);
      const read = await countChipsFromPhoto({
        apiKey: app.settings.apiKey,
        proxyUrl: app.settings.photoProxyUrl,
        dataUrl,
        chips: chips.map((c) => ({ id: c.id, name: c.name, label: c.label, valueCents: c.valueCents, rim: c.rim })),
      });
      setPhase({ name: "review", playerId, counts: read.counts, notes: read.notes });
    } catch (err) {
      const message =
        err instanceof VisionError
          ? err.message
          : "Couldn't read that photo. Try again, or enter the counts by hand.";
      setPhase({ name: "error", playerId, message });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const playerName = (id: string) => game.players.find((p) => p.id === id)?.name ?? "Player";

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
              Chips counted / money in play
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
      </div>

      {done.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          {done.map((p) => (
            <PlayerLine key={p.id} player={p} chips={chips} onOpen={() => setCounting(p.id)} onCamera={() => openCamera(p.id)} done />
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
            <button type="button" className="cam" aria-label={`Photograph ${active.name}'s chips`} onClick={() => openCamera(active.id)}>
              <IconCamera />
            </button>
            <div className="money" style={{ color: balanced ? "var(--acc)" : "var(--amber)", fontWeight: 800, fontSize: 19 }} data-testid={`total-${active.name}`}>
              {formatMoney(playerStackCents(active, chips))}
            </div>
          </div>
          <div className="pad">
            <div className="seg sm">
              <button type="button" className={active.countMode === "chips" ? "on" : ""} onClick={() => setCountMode(active.id, "chips")}>
                By chips
              </button>
              <button type="button" className={active.countMode === "total" ? "on" : ""} onClick={() => setCountMode(active.id, "total")}>
                By $ total
              </button>
            </div>
          </div>
          {active.countMode === "total" ? (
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
            <PlayerLine key={p.id} player={p} chips={chips} onOpen={() => setCounting(p.id)} onCamera={() => openCamera(p.id)} />
          ))}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-hidden
        onChange={(e) => void onFile(e.target.files?.[0])}
      />

      {phase && (
        <Sheet title={`Count ${playerName(phase.playerId)}`} onClose={() => phase.name !== "loading" && setPhase(null)}>
          {phase.name === "tips" && (
            <>
              <ul className="tips">
                {PHOTO_TIPS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (!resolveCountEndpoint(effectivePhotoProxy(app.settings.photoProxyUrl))) {
                      setPhase({
                        name: "error",
                        playerId: phase.playerId,
                        message: MISSING_PROXY_MESSAGE,
                      });
                      return;
                    }
                    if (!app.settings.apiKey.trim()) {
                      setPhase({
                        name: "error",
                        playerId: phase.playerId,
                        message: "Add your xAI API key in Settings. It stays on this phone.",
                      });
                      return;
                    }
                    fileRef.current?.click();
                  }}
                >
                  Take photo
                </button>
                <button type="button" className="btn sec2" onClick={() => setPhase(null)}>
                  Enter by hand
                </button>
              </div>
            </>
          )}
          {phase.name === "loading" && <p className="note">Counting chips…</p>}
          {phase.name === "error" && (
            <>
              <p className="note">{phase.message}</p>
              <ul className="tips">
                {PHOTO_TIPS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
              <div className="sheet-actions">
                {(!app.settings.apiKey.trim() || !resolveCountEndpoint(effectivePhotoProxy(app.settings.photoProxyUrl))) && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPhase(null);
                      openSettings();
                    }}
                  >
                    Open Settings
                  </button>
                )}
                <button type="button" className="btn sec2" onClick={() => setPhase({ name: "tips", playerId: phase.playerId })}>
                  Try again
                </button>
              </div>
            </>
          )}
          {phase.name === "review" && (
            <Review
              chips={chips}
              counts={phase.counts}
              notes={phase.notes}
              onRetake={() => setPhase({ name: "tips", playerId: phase.playerId })}
              onUse={(counts) => {
                applyPhotoCounts(phase.playerId, counts);
                setPhase(null);
              }}
            />
          )}
        </Sheet>
      )}
    </>
  );
}

function PlayerLine({
  player,
  chips,
  done,
  onOpen,
  onCamera,
}: {
  player: GamePlayer;
  chips: SnapChip[];
  done?: boolean;
  onOpen: () => void;
  onCamera: () => void;
}) {
  return (
    <div className="row" style={{ minHeight: 44 }}>
      <button type="button" onClick={onOpen} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, textAlign: "left" }}>
        <Avatar name={player.name} color={player.color} size={26} />
        <div className="grow" style={{ fontSize: 16, fontWeight: 600 }}>
          {player.name}
        </div>
      </button>
      <button type="button" className="cam" aria-label={`Photograph ${player.name}'s chips`} onClick={onCamera}>
        <IconCamera />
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

function Review({
  chips,
  counts,
  notes,
  onUse,
  onRetake,
}: {
  chips: SnapChip[];
  counts: Record<string, number>;
  notes: string;
  onUse: (counts: Record<string, number>) => void;
  onRetake: () => void;
}) {
  const [draft, setDraft] = useState(counts);
  return (
    <>
      <p className="note">{notes || "Check every color. Nothing is filled in until you use these counts."}</p>
      {chips.map((c) => (
        <div className="handoff" key={c.id}>
          <span>{c.name}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <StepButton sign="−" label={`Fewer ${c.name}`} onClick={() => setDraft({ ...draft, [c.id]: Math.max(0, (draft[c.id] ?? 0) - 1) })} />
            <b className="money" style={{ width: 28, textAlign: "center" }}>
              {draft[c.id] ?? 0}
            </b>
            <StepButton sign="+" tone="plus" label={`More ${c.name}`} onClick={() => setDraft({ ...draft, [c.id]: (draft[c.id] ?? 0) + 1 })} />
          </span>
        </div>
      ))}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={() => onUse(draft)}>
          Use these counts
        </button>
        <button type="button" className="btn sec2" onClick={onRetake}>
          Retake
        </button>
      </div>
    </>
  );
}
