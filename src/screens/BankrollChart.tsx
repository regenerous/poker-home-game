import { bankrollTicks, type BankrollPoint } from "../lib/bankroll";
import { formatSignedStake } from "../lib/money";

const W = 320;
const H = 168;
const PAD = { l: 52, r: 10, t: 12, b: 28 };

export function BankrollChart({ points, name }: { points: BankrollPoint[]; name: string }) {
  if (points.length === 0) return null;
  const dataMin = Math.min(0, ...points.map((point) => point.cumulativeCents));
  const dataMax = Math.max(0, ...points.map((point) => point.cumulativeCents));
  const ticks = bankrollTicks(dataMin, dataMax);
  const min = ticks[0] ?? 0;
  const max = ticks[ticks.length - 1] ?? 0;
  const span = Math.max(1, max - min);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const xAt = (index: number) => PAD.l + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const yAt = (cents: number) => PAD.t + ((max - cents) / span) * innerH;
  const line = points.map((point, index) => `${xAt(index)},${yAt(point.cumulativeCents)}`).join(" ");
  const last = points[points.length - 1];
  const up = (last?.cumulativeCents ?? 0) >= 0;

  return (
    <div className="bankroll" data-testid={`bankroll-${name}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} bankroll over time`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.l}
              y1={yAt(tick)}
              x2={W - PAD.r}
              y2={yAt(tick)}
              className={tick === 0 ? "bankroll-zero" : "bankroll-grid"}
            />
            <text x={PAD.l - 4} y={yAt(tick) + 3} textAnchor="end" className="bankroll-label">
              {formatSignedStake(tick)}
            </text>
          </g>
        ))}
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
      <table className="bankroll-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Game</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.gameId}>
              <td>{shortDate(point.savedAt)}</td>
              <td className={point.netCents >= 0 ? "pos" : "neg"}>{formatSignedStake(point.netCents)}</td>
              <td>{formatSignedStake(point.cumulativeCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
