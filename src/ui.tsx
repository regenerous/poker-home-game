import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import type { Tab } from "./types";
import { createPortal } from "react-dom";
import { parseChipCount } from "./lib/count";
import { formatMoney, formatPoints, parseDollarsToCents } from "./lib/money";

/** iOS Safari ignores select() during focus. Set the range again on the next turn. */
export function selectAllOnFocus(el: HTMLInputElement | HTMLTextAreaElement) {
  const apply = () => {
    const end = el.value.length;
    try {
      el.setSelectionRange(0, end);
    } catch {
      el.select();
    }
  };
  apply();
  window.setTimeout(apply, 0);
}

export function scrollWindowToTop() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

type FieldAttrs = InputHTMLAttributes<HTMLInputElement>;

export function PlainInput({ onFocus, onBlur, ...props }: FieldAttrs) {
  return (
    <input
      spellCheck={false}
      autoCorrect="off"
      autoCapitalize="off"
      {...props}
      onFocus={(e) => {
        if (e.currentTarget.type !== "color" && e.currentTarget.type !== "file") selectAllOnFocus(e.currentTarget);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        onBlur?.(e);
        scrollWindowToTop();
      }}
    />
  );
}

export function EditableCount({
  id,
  name,
  count,
  max = 500,
  onCommit,
}: {
  id: string;
  name: string;
  count: number;
  max?: number;
  onCommit: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(count));
  if (!editing) {
    return (
      <button
        type="button"
        className="stack-count"
        data-testid={`count-${id}`}
        aria-label={`Edit ${name} count`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          setDraft(String(count));
          setEditing(true);
        }}
      >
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
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => {
        const next = event.target.value.replace(/[^\d]/g, "");
        setDraft(next);
        if (/^\d+$/.test(next)) onCommit(parseChipCount(next, count, max));
      }}
      onBlur={() => {
        onCommit(parseChipCount(draft, count, max));
        setEditing(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

export function tick() {
  try {
    navigator.vibrate?.(10);
  } catch {
    /* iOS ignores vibrate; the press state still reads as a tap */
  }
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="av" style={{ background: color, width: size, height: size, fontSize: Math.round(size * 0.44) }} aria-hidden>
      {letter}
    </div>
  );
}

export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      className={on ? "sw on" : "sw"}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => {
        tick();
        onChange(!on);
      }}
    />
  );
}

export function Nav({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="nav">
      <h1>{title}</h1>
      {right}
    </div>
  );
}

const STEPS = ["Setup", "Stacks", "Play", "Count", "Settle"];

export function Stepper({ step, onBack }: { step: number; onBack?: (step: number) => void }) {
  return (
    <div className="stepper">
      <div className="bars">
        {STEPS.map((name, i) => {
          const n = i + 1;
          const filled = n <= step;
          const canBack = n < step && !!onBack;
          return (
            <button
              key={name}
              type="button"
              className={filled ? "on" : ""}
              aria-label={canBack ? `Back to ${name}` : `Step ${n}, ${name}`}
              onClick={() => canBack && onBack?.(n)}
            />
          );
        })}
      </div>
      <div className="cap">
        Step {step} of 5 · {STEPS[step - 1]}
      </div>
    </div>
  );
}

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const items = [
    ["game", "Game", <IconSpade key="g" />],
    ["chips", "Chips", <IconTarget key="c" />],
    ["standings", "Standings", <IconBars key="s" />],
    ["pots", "Pots", <IconPots key="p" />],
    ["decisions", "Decisions", <IconBulb key="d" />],
  ] as const;
  return (
    <nav className="tabbar" aria-label="Sections">
      <div className="tabbar-row">
        {items.map(([id, label, icon]) => (
          <button key={id} type="button" className={tab === id ? "tab on" : "tab"} data-testid={`tab-${id}`} onClick={() => onChange(id)}>
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

type ChipLook = { label: number | string; rim: string; stripe: string; ink: string };

export function ChipFace({ chip, size = 44, dim = false }: { chip: ChipLook; size?: number; dim?: boolean }) {
  const id = useId().replace(/:/g, "");
  const label = String(chip.label);
  const crown = size >= 40;
  const fs = (label.length >= 4 ? 19 : label.length === 3 ? 24 : 30) + (crown ? 0 : 4);
  const n = 12;
  const R = 42;
  const circ = 2 * Math.PI * R;
  const dash = (circ / n) * 0.52;
  const ty = crown ? 61 : 50;
  return (
    <svg className="chip" width={size} height={size} viewBox="0 0 100 100" style={dim ? { opacity: 0.45, filter: "grayscale(0.55)" } : undefined} aria-hidden>
      <defs>
        <radialGradient id={id} cx="32%" cy="26%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49" fill={chip.rim} />
      <circle
        cx="50"
        cy="50"
        r={R}
        fill="none"
        stroke={chip.stripe}
        strokeWidth="11"
        strokeDasharray={`${dash.toFixed(2)} ${(circ / n - dash).toFixed(2)}`}
        transform={`rotate(-${((180 / n) * 0.52).toFixed(1)} 50 50)`}
      />
      <circle cx="50" cy="50" r="35" fill={chip.rim} />
      <circle cx="50" cy="50" r="31.5" fill="#f8f2e2" stroke="#c9a24b" strokeWidth="2.4" />
      {crown && <path d="M41.5 40.5 L43 31 L47 36 L50 29.5 L53 36 L57 31 L58.5 40.5 Z" fill="#c9a24b" />}
      <text x="50" y={ty} textAnchor="middle" dominantBaseline="central" fontFamily="inherit" fontWeight="800" fontSize={fs} fill={chip.ink} letterSpacing="-0.5">
        {label}
      </text>
      <circle cx="50" cy="50" r="49" fill={`url(#${id})`} />
      <circle cx="50" cy="50" r="48.6" fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="0.8" />
    </svg>
  );
}

export function Disc({ rim, stripe, width }: { rim: string; stripe: string; width?: number }) {
  return (
    <div
      className="disc"
      style={{ width, background: `repeating-linear-gradient(90deg, ${stripe} 0 4px, transparent 4px 9px), ${rim}` }}
    />
  );
}

export function StepButton({
  sign,
  onClick,
  tone = "idle",
  label,
  large = false,
  disabled = false,
}: {
  sign: "−" | "+";
  onClick: () => void;
  tone?: "idle" | "plus";
  label: string;
  large?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={["stepbtn", tone === "plus" ? "plus" : "", large ? "lg" : ""].filter(Boolean).join(" ")}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        tick();
        onClick();
      }}
    >
      {sign}
    </button>
  );
}

export function MoneyField({
  cents,
  onChange,
  label,
  className,
  min = 0,
  max = 1_000_000,
  points = false,
}: {
  cents: number;
  onChange: (cents: number) => void;
  label: string;
  className?: string;
  min?: number;
  max?: number;
  points?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className={className ? `money-field ${className}` : "money-field"}
      value={text ?? (points ? formatPoints(cents) : formatMoney(cents))}
      spellCheck={false}
      autoCorrect="off"
      autoCapitalize="off"
      onFocus={(e) => {
        setText((Math.abs(cents) / 100).toFixed(2));
        selectAllOnFocus(e.currentTarget);
      }}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseDollarsToCents(e.target.value);
        if (parsed !== null && parsed >= min && parsed <= max) onChange(parsed);
      }}
      onBlur={() => {
        setText(null);
        scrollWindowToTop();
      }}
    />
  );
}

export function PlayMoneyBar({ realMoney, onChange }: { realMoney: boolean; onChange?: (realMoney: boolean) => void }) {
  if (realMoney && !onChange) return null;
  return (
    <div className="play-bar">
      {!realMoney && <span className="play-badge">Play money</span>}
      {onChange && (
        <button type="button" className="linkish acc" onClick={() => onChange(!realMoney)}>
          {realMoney ? "Switch to play money" : "Switch to real money"}
        </button>
      )}
    </div>
  );
}

/** Ask before a reset. Cancel is the safe choice and closes the sheet. */
export function ConfirmReset({
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Sheet title={title} onClose={onCancel}>
      <p className="note">{body}</p>
      <div className="sheet-actions">
        <button type="button" className="btn" data-testid="reset-cancel" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn sec2" data-testid="reset-confirm" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function Sheet({
  title,
  onClose,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return createPortal(
    <div className="scrim" onClick={onClose} role="presentation">
      <div className={className ? `sheet ${className}` : "sheet"} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grip" />
        <div className="sheet-title">{title}</div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Check({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="10" fill="#3fd88b" />
      <path d="M5.5 10.3l3 3 6-6.3" stroke="#0d1411" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconSpade() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2C12 2 4 8.4 4 13.2a4 4 0 0 0 7 2.6c-.2 2-.8 3.5-2 5.2h6c-1.2-1.7-1.8-3.2-2-5.2a4 4 0 0 0 7-2.6C20 8.4 12 2 12 2z" />
    </svg>
  );
}

export function IconTarget() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v3.3M12 18.2v3.3M2.5 12h3.3M18.2 12h3.3" strokeLinecap="round" />
    </svg>
  );
}

export function IconPots() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <ellipse cx="12" cy="6" rx="7" ry="2.4" />
      <path d="M5 6v4c0 1.3 3.1 2.4 7 2.4s7-1.1 7-2.4V6" />
      <path d="M5 10v4c0 1.3 3.1 2.4 7 2.4s7-1.1 7-2.4v-4" />
      <path d="M5 14v4c0 1.3 3.1 2.4 7 2.4s7-1.1 7-2.4v-4" />
    </svg>
  );
}

export function IconBulb() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M9 18h6M10 21h4" strokeLinecap="round" />
      <path d="M8.2 14.2a5.2 5.2 0 1 1 7.6 0c-.8.9-1.3 1.7-1.5 2.6H9.7c-.2-.9-.7-1.7-1.5-2.6z" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBars() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="2.5" y="11" width="5.5" height="9.5" rx="1.5" />
      <rect x="9.25" y="3.5" width="5.5" height="17" rx="1.5" />
      <rect x="16" y="14.5" width="5.5" height="6" rx="1.5" />
    </svg>
  );
}

export function IconGear() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.48-.41h-3.84a.5.5 0 0 0-.49.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.74 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.23.42.32.66.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.26.41.5.41h3.84c.24 0 .44-.17.49-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.23.09.47 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z" />
    </svg>
  );
}
