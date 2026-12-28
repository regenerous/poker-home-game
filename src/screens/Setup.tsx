import { useRef, useState } from "react";
import { buyInBigBlinds, isRealMoney, smallBlindOfBigBlind } from "../lib/money";
import { capitalizeName } from "../lib/names";
import { addPlayer, cancelSetup, dealChips, deleteRegular, isHost, removePlayer, renamePlayer, setBlind, setBuyIn, setRealMoney, togglePaid, useApp } from "../store";
import { Avatar, ConfirmReset, MoneyField, Nav, selectAllOnFocus, scrollWindowToTop, StepButton, Stepper, Toggle } from "../ui";
import { RESET_COPY } from "../lib/reset-copy";

function BlindNote({ text, testId }: { text: string | null; testId: string }) {
  if (!text) return null;
  return (
    <p className="bb-note" data-testid={testId}>
      {text}
    </p>
  );
}

export function SetupScreen() {
  const app = useApp();
  const { game } = app;
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [forgetId, setForgetId] = useState<string | null>(null);
  const forget = app.roster.find((player) => player.id === forgetId);
  const seated = new Set(game.players.map((p) => p.name.toLowerCase()));
  const regulars = app.roster.filter((r) => !seated.has(r.name.toLowerCase()));

  return (
    <>
      <Nav
        title="New Game"
        right={
          <button type="button" className="navbtn" onClick={() => setConfirmReset(true)}>
            Cancel
          </button>
        }
      />
      <Stepper step={1} />
      <div className="sec" style={{ marginTop: 2 }}>
        Game
      </div>
      <div className="seg" style={{ margin: "0 0 10px" }} role="group" aria-label="Money">
        <button type="button" className={isRealMoney(game) ? "on" : ""} onClick={() => setRealMoney(true)}>
          Real money
        </button>
        <button type="button" className={!isRealMoney(game) ? "on" : ""} onClick={() => setRealMoney(false)}>
          Just for fun
        </button>
      </div>
      <p className="help" style={{ marginTop: -4 }}>
        {isRealMoney(game) ? "Real money. Settle who pays whom at the end." : "Just for fun. No real money, and no settlement."}
      </p>
      <div className="card">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <div className="grow t1">Buy-in</div>
          <MoneyField className="buy-field" cents={game.buyInCents} onChange={setBuyIn} label="Buy-in" min={100} max={200000} points={!isRealMoney(game)} />
          <StepButton sign="−" label="Lower buy-in" onClick={() => setBuyIn(game.buyInCents - 500)} />
          <StepButton sign="+" label="Raise buy-in" onClick={() => setBuyIn(game.buyInCents + 500)} />
          <BlindNote testId="buyin-blinds" text={buyInBigBlinds(game.buyInCents, game.bbCents)} />
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <div className="grow t1">Blinds</div>
          <div className="money" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <MoneyField className="blind-field" cents={game.sbCents} onChange={(c) => setBlind("sb", c)} label="Small blind" max={100000} points={!isRealMoney(game)} />
            <span style={{ color: "var(--sub)", fontSize: 20 }}>/</span>
            <MoneyField className="blind-field" cents={game.bbCents} onChange={(c) => setBlind("bb", c)} label="Big blind" max={100000} points={!isRealMoney(game)} />
          </div>
          <BlindNote testId="blind-ratio" text={smallBlindOfBigBlind(game.sbCents, game.bbCents)} />
        </div>
      </div>

      {regulars.length > 0 && (
        <>
          <div className="sec">Regulars</div>
          <div className="regulars">
            {regulars.map((r) => (
              <span key={r.id} className="regular">
                <button type="button" onClick={() => addPlayer(capitalizeName(r.name))}>
                  + {capitalizeName(r.name)}
                </button>
                <button type="button" className="regular-del" aria-label={`Remove ${r.name} from Regulars`} onClick={() => setForgetId(r.id)}>
                  ×
                </button>
              </span>
            ))}
          </div>
        </>
      )}

      <div className="sec">
        <span>Players ({game.players.length})</span>
        <b>Paid cash?</b>
      </div>
      <div className="card">
        {game.players.map((p) => (
          <SwipeRow key={p.id} onDelete={() => removePlayer(p.id)}>
            <div className="row" style={{ minHeight: 58 }}>
              <Avatar name={p.name} color={p.color} />
              <div className="grow">
                {editing === p.id ? (
                  <input
                    className="name-field"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="words"
                    aria-label={`Rename ${p.name}`}
                    defaultValue={p.name}
                    autoFocus
                    onFocus={(e) => selectAllOnFocus(e.currentTarget)}
                    onBlur={(e) => {
                      scrollWindowToTop();
                      renamePlayer(p.id, e.target.value);
                      setEditing(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                  />
                ) : (
                  <button type="button" className="t1" onClick={() => setEditing(p.id)} style={{ textAlign: "left" }}>
                    {p.name}
                    {isHost(p.name, app.settings) && <span className="pill host">HOST</span>}
                  </button>
                )}
                <div className="t2">{p.paidCash ? "Handed cash for chips" : "No cash — settle at the end"}</div>
              </div>
              <Toggle on={p.paidCash} label={`Paid cash, ${p.name}`} onChange={() => togglePaid(p.id)} />
            </div>
          </SwipeRow>
        ))}
        <form
          className="row"
          style={{ minHeight: 56 }}
          onSubmit={(e) => {
            e.preventDefault();
            addPlayer(draft);
            setDraft("");
            inputRef.current?.blur();
          }}
        >
          <div className="plus-dashed" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M8 2.5v11M2.5 8h11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <input
            ref={inputRef}
            className="add-field"
            placeholder="Add player name"
            aria-label="Add player name"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="words"
            onFocus={(e) => selectAllOnFocus(e.currentTarget)}
            onBlur={() => scrollWindowToTop()}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            enterKeyHint="done"
          />
          <button type="submit" className="add-label">
            Add
          </button>
        </form>
      </div>

      <div className="dock">
        <button type="button" className="btn" data-testid="deal" disabled={game.players.length < 2} onClick={() => dealChips()}>
          Next: Deal Chips
        </button>
        {game.players.length < 2 && <div className="sumline">Add at least one more player.</div>}
      </div>
      {forget && (
        <ConfirmReset
          title={`Remove ${forget.name}?`}
          body={`${forget.name} leaves Regulars and any family. Past games keep the name, and a game in progress keeps them at the table.`}
          confirmLabel="Remove"
          onCancel={() => setForgetId(null)}
          onConfirm={() => {
            deleteRegular(forget.id);
            setForgetId(null);
          }}
        />
      )}
      {confirmReset && (
        <ConfirmReset
          title={RESET_COPY.setup.title}
          body={RESET_COPY.setup.body}
          confirmLabel={RESET_COPY.setup.confirmLabel}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            cancelSetup();
            setConfirmReset(false);
          }}
        />
      )}
    </>
  );
}

function SwipeRow({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const start = useRef(0);
  return (
    <div className={open ? "swipe open" : "swipe"}>
      <button type="button" className="swipe-del" onClick={onDelete}>
        Remove
      </button>
      <div
        className="swipe-face"
        onPointerDown={(e) => {
          start.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const dx = e.clientX - start.current;
          if (dx < -56) setOpen(true);
          else if (dx > 24) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
