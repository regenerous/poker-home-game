import { formatSignedStake } from "../lib/money";
import type { BankrollPoint } from "../lib/bankroll";

const W = 320;
const H = 148;
const PAD = { l: 46, r: 10, t: 12, b: 28 };

export function BankrollChart({ points, name }: { points: BankrollPoint[]; name: string }) {
  if (points.length === 0) return null;
  const values = [0, ...points.map((point) => point.cumulativeCents)];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const xAt = (index: number) => PAD.l + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const yAt = (cents: number) => PAD.t + ((max - cents) / span) * innerH;
  const zeroY = yAt(0);
  const line = points.map((point, index) => `${xAt(index)},${yAt(point.cumulativeCents)}`).join(" ");
  const last = points[points.length - 1];
  const up = (last?.cumulativeCents ?? 0) >= 0;

  return (
    <div className="bankroll" data-testid={`bankroll-${name}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} bankroll over time`}>
        <line x1={PAD.l} y1={zeroY} x2={W - PAD.r} y2={zeroY} className="bankroll-zero" />
        <text x={4} y={yAt(max) + 4} className="bankroll-label">
          {formatSignedStake(max)}
        </text>
        <text x={4} y={yAt(min) + 4} className="bankroll-label">
          {formatSignedStake(min)}
        </text>
        {points.length > 1 && <polyline points={line} className={up ? "bankroll-line up" : "bankroll-line down"} />}
        {points.map((point, index) => (
          <circle
            key={point.gameId}
            cx={xAt(index)}
            cy={yAt(point.cumulativeCents)}
            r={points.length === 1 ? 5 : 3.5}
            className={point.cumulativeCents >= 0 ? "bankroll-dot up" : "bankroll-dot down"}
          />
        ))}
        <text x={PAD.l} y={H - 8} className="bankroll-label">
          {shortDate(points[0].savedAt)}
        </text>
        {points.length > 1 && (
          <text x={W - PAD.r} y={H - 8} textAnchor="end" className="bankroll-label">
            {shortDate(last.savedAt)}
          </text>
        )}
      </svg>
      <p className="bankroll-note">
        {points.length === 1
          ? `One game · ${formatSignedStake(last.cumulativeCents)}`
          : `${points.length} games · now ${formatSignedStake(last.cumulativeCents)}`}
      </p>
    </div>
  );
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
