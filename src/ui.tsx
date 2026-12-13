import { useId, useState, type ReactNode } from "react";
import { formatMoney, parseDollarsToCents } from "./lib/money";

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

export function TabBar({ tab, onChange }: { tab: "game" | "chips" | "standings"; onChange: (tab: "game" | "chips" | "standings") => void }) {
  const items = [
    ["game", "Game", <IconSpade key="g" />],
    ["chips", "Chips", <IconTarget key="c" />],
    ["standings", "Standings", <IconBars key="s" />],
  ] as const;
  return (
    <nav className="tabbar" aria-label="Sections">
      {items.map(([id, label, icon]) => (
        <button key={id} type="button" className={tab === id ? "tab on" : "tab"} onClick={() => onChange(id)}>
          {icon}
          <span>{label}</span>
        </button>
      ))}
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

export function Disc({ rim, stripe, width = 42 }: { rim: string; stripe: string; width?: number }) {
  return (
    <div
      className="disc"
      style={{ width, background: `repeating-linear-gradient(90deg, ${stripe} 0 4px, transparent 4px 9px), ${rim}` }}
    />
  );
}

export function StepButton({ sign, onClick, tone = "idle", label }: { sign: "−" | "+"; onClick: () => void; tone?: "idle" | "plus"; label: string }) {
  return (
    <button type="button" className={tone === "plus" ? "stepbtn plus" : "stepbtn"} aria-label={label} onClick={() => { tick(); onClick(); }}>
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
}: {
  cents: number;
  onChange: (cents: number) => void;
  label: string;
  className?: string;
  min?: number;
  max?: number;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className={className ? `money-field ${className}` : "money-field"}
      value={text ?? formatMoney(cents)}
      onFocus={(e) => {
        setText((Math.abs(cents) / 100).toFixed(2));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseDollarsToCents(e.target.value);
        if (parsed !== null && parsed >= min && parsed <= max) onChange(parsed);
      }}
      onBlur={() => setText(null)}
    />
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="scrim" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grip" />
        <div className="sheet-title">{title}</div>
        {children}
      </div>
    </div>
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

export function IconBars() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="2.5" y="11" width="5.5" height="9.5" rx="1.5" />
      <rect x="9.25" y="3.5" width="5.5" height="17" rx="1.5" />
      <rect x="16" y="14.5" width="5.5" height="6" rx="1.5" />
    </svg>
  );
}

export function IconCamera() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 8.5h3l1.5-2.5h7L17 8.5h3a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5z" strokeLinejoin="round" />
      <circle cx="12" cy="14" r="3.2" />
    </svg>
  );
}

export function IconGear() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5" strokeLinecap="round" />
    </svg>
  );
}
