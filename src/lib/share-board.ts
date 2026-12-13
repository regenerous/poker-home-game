import { formatMoney, formatSigned } from "./money";
import { rankPlayers, type BoardPlayer } from "./leaderboard";

export const SHARE_W = 1080;
export const SHARE_H = 1350;

type Ctx = CanvasRenderingContext2D;

function cup(ctx: Ctx, x: number, y: number, scale: number, metal: "gold" | "silver" | "bronze") {
  const colors =
    metal === "gold"
      ? ["#fff4c8", "#e0b44a", "#8a6416"]
      : metal === "silver"
        ? ["#ffffff", "#c5ced6", "#6e7c88"]
        : ["#f6d2b0", "#c4844a", "#7a4520"];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const g = ctx.createLinearGradient(0, 0, 0, 78);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.45, colors[1]);
  g.addColorStop(1, colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(18, 8);
  ctx.lineTo(54, 8);
  ctx.quadraticCurveTo(58, 36, 36, 48);
  ctx.quadraticCurveTo(14, 36, 18, 8);
  ctx.fill();
  ctx.strokeStyle = colors[2];
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(12, 22, 10, -0.4, 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(60, 22, 10, 2.2, 3.6);
  ctx.stroke();
  ctx.fillRect(32, 48, 8, 14);
  ctx.beginPath();
  ctx.moveTo(20, 66);
  ctx.lineTo(52, 66);
  ctx.lineTo(48, 74);
  ctx.lineTo(24, 74);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Paint a 1080×1350 leaderboard. Rankings and nets only. */
export function paintLeaderboard(ctx: Ctx, players: BoardPlayer[], when: string) {
  const ranked = rankPlayers(players);
  ctx.fillStyle = "#0d1411";
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);
  const glow = ctx.createRadialGradient(540, 80, 20, 540, 200, 620);
  glow.addColorStop(0, "#3a3420");
  glow.addColorStop(1, "rgba(13,20,17,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHARE_W, 520);

  ctx.fillStyle = "#f4efe2";
  ctx.font = "700 40px -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`Home Game  •  ${when}`, 540, 100);

  const podium = ranked.filter((p) => p.rank <= 3);
  const slots = [
    podium.filter((p) => p.rank === 2),
    podium.filter((p) => p.rank === 1),
    podium.filter((p) => p.rank === 3),
  ];
  slots.forEach((group, index) => {
    if (!group.length) return;
    const cx = 180 + index * 360;
    const metal = index === 1 ? "gold" : index === 0 ? "silver" : "bronze";
    const lift = index === 1 ? 0 : 36;
    cup(ctx, cx - 36, 150 + lift, 1, metal);
    group.forEach((player, i) => {
      const y = 270 + lift + i * 78;
      ctx.fillStyle = "#16211c";
      roundRect(ctx, cx - 150, y, 300, 70, 16);
      ctx.fill();
      ctx.fillStyle = player.color;
      ctx.beginPath();
      ctx.arc(cx - 112, y + 35, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f4efe2";
      ctx.font = "700 28px -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(trim(player.name, 12), cx - 84, y + 32);
      ctx.fillStyle = player.netCents >= 0 ? "#3ddc8a" : "#ff6259";
      ctx.font = "800 26px -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(formatSigned(player.netCents), cx + 132, y + 32);
      ctx.textAlign = "left";
      ctx.fillStyle = "#8ea59b";
      ctx.font = "500 18px -apple-system, Segoe UI, sans-serif";
      ctx.fillText(`in ${formatMoney(player.buyInCents)} · out ${formatMoney(player.finalCents)}`, cx - 84, y + 56);
    });
  });

  const extraRows = Math.max(0, ...slots.map((group) => group.length - 1));
  let y = 480 + extraRows * 78;
  ctx.textAlign = "left";
  for (const player of ranked) {
    if (y > 1240) break;
    ctx.fillStyle = "#16211c";
    roundRect(ctx, 70, y, 940, 64, 14);
    ctx.fill();
    ctx.fillStyle = "#e8c56a";
    ctx.font = "800 28px -apple-system, Segoe UI, sans-serif";
    ctx.fillText(String(player.rank), 96, y + 42);
    ctx.fillStyle = "#f4efe2";
    ctx.font = "600 28px -apple-system, Segoe UI, sans-serif";
    ctx.fillText(trim(player.name, 18), 170, y + 42);
    ctx.textAlign = "right";
    ctx.fillStyle = player.netCents >= 0 ? "#3ddc8a" : "#ff6259";
    ctx.font = "800 28px -apple-system, Segoe UI, sans-serif";
    ctx.fillText(formatSigned(player.netCents), 980, y + 42);
    ctx.textAlign = "left";
    y += 76;
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#8ea59b";
  ctx.font = "600 24px -apple-system, Segoe UI, sans-serif";
  ctx.fillText("Home Game", 540, 1310);
}

function trim(name: string, max: number) {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
