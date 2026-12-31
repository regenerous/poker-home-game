import { formatSignedStake, formatStake } from "./money";
import { formatResultWhen, rankMarker, rankPlayers, resultDetail, resultMeta, type BoardPlayer } from "./leaderboard";

/** Logical width. The bitmap is twice this so medals stay sharp. */
export const SHARE_W = 1080;
export const SHARE_SCALE = 2;

const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const TEXT = '-apple-system, "Segoe UI", sans-serif';

type Ctx = CanvasRenderingContext2D;

export type ShareLine = { text: string; amount?: string };

export function shareBoardHeight(playerCount: number, settlementCount = 0): number {
  const row = 148;
  const settle = settlementCount > 0 ? 56 + settlementCount * 64 : 0;
  return 56 + 118 + playerCount * row + settle + 36 + 92;
}

/** Paint the Final Results card. Rankings and nets only. */
export function paintLeaderboard(
  ctx: Ctx,
  players: BoardPlayer[],
  when: Date,
  buyInCents: number,
  startedAt: Date | null,
  settlement: ShareLine[] = [],
  playMoney = false,
  netsOnly = false,
) {
  const ranked = rankPlayers(players);
  const width = SHARE_W;
  const height = shareBoardHeight(ranked.length, settlement.length);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  const cardH = height - 72;
  roundRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = "#1c1c1e";
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = "#8e8e93";
  ctx.font = `600 34px ${TEXT}`;
  ctx.fillText(playMoney ? "Home Game • Final Results • Play money" : "Home Game • Final Results", cardX + 36, cardY + 64);

  let y = cardY + 96;
  for (const player of ranked) {
    const rowH = 148;
    const medal = player.rank <= 3;
    ctx.textAlign = "center";
    if (medal) {
      ctx.font = `64px ${EMOJI}`;
      ctx.fillText(rankMarker(player.rank), cardX + 64, y + 78);
    } else {
      ctx.fillStyle = "#8e8e93";
      ctx.font = `600 40px ${TEXT}`;
      ctx.fillText(String(player.rank), cardX + 64, y + 78);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 40px ${TEXT}`;
    ctx.fillText(fit(ctx, player.name, 520), cardX + 118, y + 58);
    ctx.fillStyle = "#8e8e93";
    ctx.font = `500 26px ${TEXT}`;
    ctx.fillText(fit(ctx, netsOnly ? "Entered by hand" : resultDetail(player), 560), cardX + 118, y + 100);

    ctx.textAlign = "right";
    ctx.fillStyle = player.netCents >= 0 ? "#30d158" : "#ff453a";
    ctx.font = `700 40px ${TEXT}`;
    ctx.fillText(formatSignedStake(player.netCents), cardX + cardW - 36, y + 58);
    ctx.fillStyle = "#8e8e93";
    ctx.font = `500 24px ${TEXT}`;
    if (!netsOnly) ctx.fillText(`bought in: ${formatStake(player.buyInCents)}`, cardX + cardW - 36, y + 100);
    y += rowH;
  }

  if (settlement.length > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#8e8e93";
    ctx.font = `600 28px ${TEXT}`;
    ctx.fillText("Settlement", cardX + 36, y + 36);
    y += 56;
    for (const line of settlement) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 32px ${TEXT}`;
      ctx.fillText(fit(ctx, line.text, line.amount ? 640 : 900), cardX + 36, y + 40);
      if (line.amount) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#30d158";
        ctx.font = `700 32px ${TEXT}`;
        ctx.fillText(line.amount, cardX + cardW - 36, y + 40);
      }
      y += 64;
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#8e8e93";
  ctx.font = `500 26px ${TEXT}`;
  const foot = cardY + cardH - 64;
  ctx.fillText(formatResultWhen(when), width / 2, foot);
  ctx.fillText(netsOnly ? "Entered by hand" : resultMeta(buyInCents, startedAt, when), width / 2, foot + 36);
}

function fit(ctx: Ctx, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > maxWidth) next = next.slice(0, -1);
  return `${next}…`;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
