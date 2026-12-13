import { useId } from "react";
import { boardDate, leaderboardShareText, rankPlayers, type BoardPlayer } from "../lib/leaderboard";
import { formatMoney, formatSigned } from "../lib/money";
import { paintLeaderboard, SHARE_H, SHARE_W } from "../lib/share-board";
import { showFlash } from "../store";
import { Avatar } from "../ui";

export function Trophy({ place, size = 36 }: { place: "gold" | "silver" | "bronze"; size?: number }) {
  const id = useId().replace(/:/g, "");
  const stops =
    place === "gold"
      ? ["#fff6cf", "#e2b44a", "#8d6418"]
      : place === "silver"
        ? ["#ffffff", "#c9d2da", "#6d7b88"]
        : ["#f8d4b4", "#c4844a", "#7a4520"];
  return (
    <svg className="trophy" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={`${id}-m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={stops[0]} />
          <stop offset="0.48" stopColor={stops[1]} />
          <stop offset="1" stopColor={stops[2]} />
        </linearGradient>
      </defs>
      <path fill={`url(#${id}-m)`} d="M20 8h24c1 14-4 26-12 32C24 34 19 22 20 8z" />
      <path d="M18 14c-8 1-12 8-10 14 2 4 8 5 12 2" fill="none" stroke={`url(#${id}-m)`} strokeWidth="3" strokeLinecap="round" />
      <path d="M46 14c8 1 12 8 10 14-2 4-8 5-12 2" fill="none" stroke={`url(#${id}-m)`} strokeWidth="3" strokeLinecap="round" />
      <path fill={`url(#${id}-m)`} d="M29 40h6v8h-6z" />
      <path fill={`url(#${id}-m)`} d="M20 50h24l-3 8H23z" />
      <path d="M26 16c4 6 8 6 12 0" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Leaderboard({ players, when }: { players: BoardPlayer[]; when?: Date }) {
  const ranked = rankPlayers(players);
  const podium = ranked.filter((p) => p.rank <= 3);
  const rest = ranked.filter((p) => p.rank > 3);
  const date = boardDate(when ?? new Date());
  const gold = podium.filter((p) => p.rank === 1);
  const silver = podium.filter((p) => p.rank === 2);
  const bronze = podium.filter((p) => p.rank === 3);

  async function shareBoard() {
    const text = leaderboardShareText(players, date);
    const canvas = document.createElement("canvas");
    canvas.width = SHARE_W;
    canvas.height = SHARE_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    paintLeaderboard(ctx, players, date);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "home-game.png", { type: "image/png" });
    const shareFiles = navigator.canShare?.({ files: [file] }) ?? false;
    if (shareFiles) {
      try {
        await navigator.share({ files: [file], title: `Home Game • ${date}`, text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "home-game.png";
    link.click();
    URL.revokeObjectURL(url);
    try {
      if (navigator.share) await navigator.share({ title: `Home Game • ${date}`, text });
      else {
        await navigator.clipboard.writeText(text);
        showFlash("Rankings copied");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") showFlash("Image saved");
    }
  }

  return (
    <section className="board" aria-label="Tonight's results">
      <div className="board-head">
        <div className="sec" style={{ margin: 0 }}>
          Tonight&apos;s results
        </div>
        <button type="button" className="navbtn" data-testid="share-board" onClick={() => void shareBoard()}>
          Share
        </button>
      </div>
      <div className="podium">
        {silver.map((p) => (
          <PodiumCard key={p.id} player={p} place="silver" />
        ))}
        {gold.map((p) => (
          <PodiumCard key={p.id} player={p} place="gold" hero />
        ))}
        {bronze.map((p) => (
          <PodiumCard key={p.id} player={p} place="bronze" />
        ))}
      </div>
      {rest.length > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          {rest.map((p) => (
            <div className="row board-row" key={p.id}>
              <div className="rank">{p.rank}</div>
              <Avatar name={p.name} color={p.color} size={36} />
              <div className="grow">
                <div className="player-name">
                  <span className="player-name-text">{p.name}</span>
                </div>
                <div className="t2 money">
                  in {formatMoney(p.buyInCents)} · out {formatMoney(p.finalCents)}
                </div>
              </div>
              <div className={p.netCents >= 0 ? "money pos" : "money neg"} style={{ fontWeight: 800, fontSize: 18 }}>
                {formatSigned(p.netCents)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PodiumCard({
  player,
  place,
  hero = false,
}: {
  player: ReturnType<typeof rankPlayers>[number];
  place: "gold" | "silver" | "bronze";
  hero?: boolean;
}) {
  return (
    <article className={hero ? `podium-card hero-card ${place}` : `podium-card ${place}`}>
      {hero && (
        <>
          <div className="shine" />
          <div className="confetti" aria-hidden>
            <i /><i /><i /><i /><i /><i />
          </div>
        </>
      )}
      <Trophy place={place} size={hero ? 52 : 36} />
      <Avatar name={player.name} color={player.color} size={hero ? 48 : 36} />
      <div className="podium-name">{player.name}</div>
      <div className={player.netCents >= 0 ? "money pos podium-net" : "money neg podium-net"}>{formatSigned(player.netCents)}</div>
      <div className="t2 money podium-io">
        in {formatMoney(player.buyInCents)} · out {formatMoney(player.finalCents)}
      </div>
    </article>
  );
}
