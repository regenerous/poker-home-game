import { rankMarker } from "./leaderboard";
import { formatSignedStake } from "./money";
import type { StandingRow } from "./standings";

export const STANDINGS_SHARE_W = 1080;
export const STANDINGS_SHARE_SCALE = 2;

const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const TEXT = '-apple-system, "Segoe UI", sans-serif';

export function standingsShareTitle(kind: "real" | "play", mode: "tonight" | "all", when: Date): string {
  const view = `${kind === "play" ? "Play money" : "Real money"} · ${mode === "tonight" ? "Tonight" : "All-time"}`;
  const date = when.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `${view} · ${date}`;
}

export function standingsShareHeight(playerCount: number): number {
  return 56 + 150 + playerCount * 132 + 72;
}

export function paintStandings(
  ctx: CanvasRenderingContext2D,
  rows: StandingRow[],
  kind: "real" | "play",
  mode: "tonight" | "all",
  when: Date,
) {
  const width = STANDINGS_SHARE_W;
  const height = standingsShareHeight(rows.length);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  roundRect(ctx, cardX, cardY, cardW, height - 72, 28);
  ctx.fillStyle = "#1c1c1e";
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = "#8e8e93";
  ctx.font = `600 32px ${TEXT}`;
  ctx.fillText("Home Game • Standings", cardX + 36, cardY + 58);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 40px ${TEXT}`;
  ctx.fillText(standingsShareTitle(kind, mode, when), cardX + 36, cardY + 112);
  if (kind === "play") {
    ctx.fillStyle = "#f5b83d";
    ctx.font = `700 28px ${TEXT}`;
    ctx.fillText("Play money", cardX + 36, cardY + 154);
  }

  let y = cardY + (kind === "play" ? 188 : 150);
  rows.forEach((row) => {
    const medal = row.rank <= 3;
    ctx.textAlign = "center";
    if (medal) {
      ctx.font = `56px ${EMOJI}`;
      ctx.fillText(rankMarker(row.rank), cardX + 56, y + 62);
    } else {
      ctx.fillStyle = "#8e8e93";
      ctx.font = `600 32px ${TEXT}`;
      ctx.fillText(String(row.rank), cardX + 56, y + 52);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 40px ${TEXT}`;
    ctx.fillText(row.name, cardX + 96, y + 42);
    ctx.fillStyle = "#8e8e93";
    ctx.font = `500 26px ${TEXT}`;
    const detail =
      mode === "all"
        ? `${row.games} game${row.games === 1 ? "" : "s"} · ${formatSignedStake(Math.round(row.netCents / Math.max(1, row.games)))} / game`
        : `${row.games} game${row.games === 1 ? "" : "s"}`;
    ctx.fillText(detail, cardX + 96, y + 82);
    ctx.textAlign = "right";
    ctx.fillStyle = row.netCents >= 0 ? "#30d158" : "#ff453a";
    ctx.font = `800 42px ${TEXT}`;
    ctx.fillText(formatSignedStake(row.netCents), cardX + cardW - 36, y + 56);
    y += 132;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
