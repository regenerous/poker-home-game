import { useRef, useState } from "react";
import { cashedOutCents, countedOnTable, isCashedOut, playerStackCents, tableTargetCents } from "../lib/game";
import { formatMoney } from "../lib/money";
import { countFromWeight, formatGrams, parseGramsToCg } from "../lib/weight";
import {
  MISSING_PROXY_MESSAGE,
  PHOTO_TIPS,
  VisionError,
  countChipsFromPhoto,
  downscaleImage,
  effectivePhotoProxy,
  formatPhotoCost,
  resolveCountEndpoint,
  resolveVisionModel,
  type ChipCountRead,
  type StackNote,
} from "../lib/vision";
import {
  applyPhotoCounts,
  bumpChip,
  confirmPlayer,
  goToStep,
  openSettle,
  openSettings,
  setCountMode,
  setCounting,
  setChipWeight,
  setPlayerPhoto,
  setPlayerTotal,
  useApp,
} from "../store";
import type { GamePlayer, SnapChip } from "../types";
import { Avatar, Check, ChipFace, IconCamera, MoneyField, Nav, PlainInput, Sheet, StepButton, Stepper } from "../ui";

type Progress = "pending" | "counting" | "done" | "error";

type Phase =
  | { name: "tips"; playerId: string }
  | { name: "saved"; playerId: string }
  | { name: "loading"; ids: string[]; progress: Record<string, Progress>; error?: string }
  | {
      name: "review";
      ids: string[];
      index: number;
      reads: Record<string, ChipCountRead>;
      drafts: Record<string, Record<string, number>>;
    }
  | { name: "error"; playerId: string; message: string };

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
  const [phase, setPhase] = useState<Phase | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileFor = useRef<string | null>(null);
  const leftApp = useRef(false);
  const photos = app.photos;
  const visionChips = chips.map((c) => ({ id: c.id, name: c.name, label: c.label, valueCents: c.valueCents, rim: c.rim }));
  const pct = pot > 0 ? Math.min(100, Math.max(0, (counted / pot) * 100)) : 0;

  function openCamera(playerId: string) {
    fileFor.current = playerId;
    setCounting(playerId);
    setPhase({ name: "tips", playerId });
  }

  async function onFile(file: File | undefined) {
    const playerId = fileFor.current;
    if (!file || !playerId) return;
    try {
      const dataUrl = await downscaleImage(file, 1280, 0.8);
      setPlayerPhoto(playerId, dataUrl);
      setPhase({ name: "saved", playerId });
    } catch {
      setPhase({ name: "error", playerId, message: "Couldn't read that photo. Try again, or enter the counts by hand." });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function countIds(ids: string[]) {
    if (!resolveCountEndpoint(effectivePhotoProxy(app.settings.photoProxyUrl))) {
      setPhase({ name: "error", playerId: ids[0] ?? "", message: MISSING_PROXY_MESSAGE });
      return;
    }
    if (!app.settings.apiKey.trim()) {
      setPhase({ name: "error", playerId: ids[0] ?? "", message: "Add your xAI API key in Settings. It stays on this phone." });
      return;
    }
    leftApp.current = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") leftApp.current = true;
    };
    document.addEventListener("visibilitychange", onHide);
    const progress: Record<string, Progress> = Object.fromEntries(ids.map((id) => [id, "pending"]));
    const reads: Record<string, ChipCountRead> = {};
    const failures: Record<string, string> = {};
    setPhase({ name: "loading", ids, progress: { ...progress } });
    let cursor = 0;
    const worker = async () => {
      while (cursor < ids.length) {
        const id = ids[cursor++];
        progress[id] = "counting";
        setPhase({ name: "loading", ids, progress: { ...progress } });
        try {
          const dataUrl = photos[id];
          if (!dataUrl) throw new Error("missing photo");
          reads[id] = await countChipsFromPhoto({
            apiKey: app.settings.apiKey,
            proxyUrl: app.settings.photoProxyUrl,
            model: resolveVisionModel(app.settings.visionModel),
            dataUrl,
            chips: visionChips,
          });
          progress[id] = "done";
        } catch (err) {
          progress[id] = "error";
          failures[id] =
            leftApp.current
              ? "Counting stopped because the app was in the background. Stay on this screen and try again."
              : err instanceof VisionError
                ? err.message
                : "Couldn't count that photo. Try again.";
        }
        setPhase({ name: "loading", ids, progress: { ...progress } });
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(3, ids.length) }, () => worker()));
    } finally {
      document.removeEventListener("visibilitychange", onHide);
    }
    const ok = ids.filter((id) => reads[id]);
    if (!ok.length) {
      setPhase({ name: "error", playerId: ids[0] ?? "", message: Object.values(failures)[0] ?? "Couldn't count those photos." });
      return;
    }
    setPhase({
      name: "review",
      ids: ok,
      index: 0,
      reads,
      drafts: Object.fromEntries(ok.map((id) => [id, { ...reads[id].counts }])),
    });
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
            <PlayerLine key={p.id} player={p} chips={chips} photo={photos[p.id]} onOpen={() => setCounting(p.id)} onCamera={() => openCamera(p.id)} onRemove={() => setPlayerPhoto(p.id, null)} done />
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
            {photos[active.id] ? (
              <button type="button" className="cam" aria-label={`Retake ${active.name}'s photo`} onClick={() => openCamera(active.id)}>
                <img className="thumb" src={photos[active.id]} alt="" />
              </button>
            ) : (
              <button type="button" className="cam" aria-label={`Photograph ${active.name}'s chips`} onClick={() => openCamera(active.id)}>
                <IconCamera />
              </button>
            )}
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
                By $
              </button>
              <button type="button" className={active.countMode === "weight" ? "on" : ""} onClick={() => setCountMode(active.id, "weight")}>
                By weight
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
            <PlayerLine key={p.id} player={p} chips={chips} photo={photos[p.id]} onOpen={() => setCounting(p.id)} onCamera={() => openCamera(p.id)} onRemove={() => setPlayerPhoto(p.id, null)} />
          ))}
        </div>
      )}

      {Object.keys(photos).length > 0 && (
        <div className="dock">
          <button
            type="button"
            className="btn"
            onClick={() => void countIds(game.players.map((p) => p.id).filter((id) => photos[id]))}
          >
            Count all photos ({Object.keys(photos).length})
          </button>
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
        <Sheet
          title={phase.name === "review" ? `Check ${playerName(phase.ids[phase.index])}` : phase.name === "loading" ? "Counting chips" : `Photo · ${playerName("playerId" in phase ? phase.playerId : "")}`}
          onClose={() => phase.name !== "loading" && setPhase(null)}
        >
          {phase.name === "tips" && (
            <>
              <ul className="tips">
                {PHOTO_TIPS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                  Take photo
                </button>
                <button type="button" className="btn sec2" onClick={() => setPhase(null)}>
                  Enter by hand
                </button>
              </div>
            </>
          )}
          {phase.name === "saved" && (
            <>
              <img src={photos[phase.playerId]} alt="" style={{ width: "100%", borderRadius: 12, maxHeight: 220, objectFit: "cover" }} />
              <p className="note">Saved on {playerName(phase.playerId)}. Count this stack now, or photograph the others and count them together.</p>
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={() => void countIds([phase.playerId])}>
                  Count this photo
                </button>
                <button type="button" className="btn sec2" onClick={() => openCamera(phase.playerId)}>
                  Retake
                </button>
                <button
                  type="button"
                  className="btn sec2"
                  onClick={() => {
                    setPlayerPhoto(phase.playerId, null);
                    setPhase(null);
                  }}
                >
                  Remove photo
                </button>
              </div>
            </>
          )}
          {phase.name === "loading" && (
            <div className="count-wait">
              <div className="spinner" aria-hidden />
              <p style={{ fontWeight: 700 }}>Counting chips in the photo…</p>
              <p className="note">Stay in the app. Don't switch away or lock the phone, or the count can fail.</p>
              {phase.ids.map((id) => (
                <div key={id} className="handoff">
                  <span>{playerName(id)}</span>
                  <b>{phase.progress[id]}</b>
                </div>
              ))}
            </div>
          )}
          {phase.name === "error" && (
            <>
              <p className="note">{phase.message}</p>
              <div className="sheet-actions">
                {(!app.settings.apiKey.trim() || !resolveCountEndpoint(effectivePhotoProxy(app.settings.photoProxyUrl))) && (
                  <button type="button" className="btn" onClick={() => { setPhase(null); openSettings(); }}>
                    Open Settings
                  </button>
                )}
                <button type="button" className="btn sec2" onClick={() => photos[phase.playerId] ? void countIds([phase.playerId]) : setPhase({ name: "tips", playerId: phase.playerId })}>
                  Try again
                </button>
              </div>
            </>
          )}
          {phase.name === "review" && (
            <Review
              name={playerName(phase.ids[phase.index])}
              place={`${phase.index + 1} of ${phase.ids.length}`}
              chips={chips}
              read={phase.reads[phase.ids[phase.index]]}
              counts={phase.drafts[phase.ids[phase.index]]}
              onChange={(counts) =>
                setPhase({ ...phase, drafts: { ...phase.drafts, [phase.ids[phase.index]]: counts } })
              }
              onRetake={() => openCamera(phase.ids[phase.index])}
              onPrev={phase.index > 0 ? () => setPhase({ ...phase, index: phase.index - 1 }) : undefined}
              onNext={
                phase.index < phase.ids.length - 1
                  ? () => setPhase({ ...phase, index: phase.index + 1 })
                  : () => {
                      for (const id of phase.ids) applyPhotoCounts(id, phase.drafts[id]);
                      setPhase(null);
                    }
              }
              nextLabel={phase.index < phase.ids.length - 1 ? "Next player" : "Use these counts"}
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
  photo,
  done,
  onOpen,
  onCamera,
  onRemove,
}: {
  player: GamePlayer;
  chips: SnapChip[];
  photo?: string;
  done?: boolean;
  onOpen: () => void;
  onCamera: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="row" style={{ minHeight: 44 }}>
      <button type="button" onClick={onOpen} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, textAlign: "left" }}>
        <Avatar name={player.name} color={player.color} size={26} />
        <div className="grow" style={{ fontSize: 16, fontWeight: 600 }}>
          {player.name}
        </div>
      </button>
      {photo ? (
        <button type="button" aria-label={`Remove ${player.name}'s photo`} onClick={onRemove}>
          <img className="thumb" src={photo} alt="" />
        </button>
      ) : null}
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
  name,
  place,
  chips,
  read,
  counts,
  onChange,
  onRetake,
  onPrev,
  onNext,
  nextLabel,
}: {
  name: string;
  place: string;
  chips: SnapChip[];
  read: ChipCountRead;
  counts: Record<string, number>;
  onChange: (counts: Record<string, number>) => void;
  onRetake: () => void;
  onPrev?: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const stacksFor = (id: string): StackNote[] => read.stacks.filter((s) => s.id === id);
  return (
    <>
      <p className="note">
        {name} · {place}
        {read.usage?.cents != null ? ` · ${formatPhotoCost(read.usage.cents)}` : ""}
        {read.confidence != null ? ` · confidence ${Math.round(read.confidence * 100)}%` : ""}
      </p>
      {read.notes ? <p className="note">{read.notes}</p> : <p className="note">Check each stack. Plus and minus fix a wrong edge count.</p>}
      {chips.map((c) => (
        <div key={c.id} style={{ padding: "6px 0" }}>
          <div className="handoff">
            <span>
              {c.name} <span className="t2">{formatMoney(c.valueCents)}</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <StepButton sign="−" label={`Fewer ${c.name}`} onClick={() => onChange({ ...counts, [c.id]: Math.max(0, (counts[c.id] ?? 0) - 1) })} />
              <b className="money" style={{ width: 28, textAlign: "center" }}>
                {counts[c.id] ?? 0}
              </b>
              <StepButton sign="+" tone="plus" label={`More ${c.name}`} onClick={() => onChange({ ...counts, [c.id]: (counts[c.id] ?? 0) + 1 })} />
            </span>
          </div>
          {stacksFor(c.id).map((s, i) => (
            <div key={i} className="t2" style={{ marginLeft: 4 }}>
              Edges seen: {s.edges ?? s.count}
            </div>
          ))}
        </div>
      ))}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onNext}>
          {nextLabel}
        </button>
        {onPrev && (
          <button type="button" className="btn sec2" onClick={onPrev}>
            Previous player
          </button>
        )}
        <button type="button" className="btn sec2" onClick={onRetake}>
          Retake
        </button>
      </div>
    </>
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
