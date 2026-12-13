import { formatResultWhen, leaderboardShareText, rankMarker, rankPlayers, resultDetail, resultMeta, type BoardPlayer } from "../lib/leaderboard";
import { formatMoney, formatSigned } from "../lib/money";
import { paintLeaderboard, SHARE_SCALE, SHARE_W, shareBoardHeight } from "../lib/share-board";
import { showFlash } from "../store";

export function Leaderboard({
  players,
  buyInCents,
  startedAt,
  endedAt,
}: {
  players: BoardPlayer[];
  buyInCents: number;
  startedAt?: Date | null;
  endedAt?: Date | null;
}) {
  const ranked = rankPlayers(players);
  const ended = endedAt ?? new Date();

  async function shareBoard() {
    const when = formatResultWhen(ended);
    const text = leaderboardShareText(players, when);
    const height = shareBoardHeight(ranked.length);
    const canvas = document.createElement("canvas");
    canvas.width = SHARE_W * SHARE_SCALE;
    canvas.height = height * SHARE_SCALE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(SHARE_SCALE, SHARE_SCALE);
    paintLeaderboard(ctx, players, ended, buyInCents, startedAt ?? null);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "home-game.png", { type: "image/png" });
    const title = "Home Game • Final Results";
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title, text });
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
      if (navigator.share) await navigator.share({ title, text });
      else {
        await navigator.clipboard.writeText(text);
        showFlash("Rankings copied");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") showFlash("Image saved");
    }
  }

  return (
    <section className="final" aria-label="Final results">
      <div className="board-head">
        <div />
        <button type="button" className="navbtn" data-testid="share-board" onClick={() => void shareBoard()}>
          Share
        </button>
      </div>
      <div className="final-card">
        <h2 className="final-title">Final Results</h2>
        {ranked.map((player) => (
          <div className="final-row" key={player.id}>
            <div className={player.rank <= 3 ? "final-rank medal" : "final-rank num"} aria-label={`Place ${player.rank}`}>
              {rankMarker(player.rank)}
            </div>
            <div className="grow">
              <div className="final-name">{player.name}</div>
              <div className="final-sub">{resultDetail(player)}</div>
            </div>
            <div className="final-money">
              <div className={player.netCents >= 0 ? "final-net pos" : "final-net neg"}>{formatSigned(player.netCents)}</div>
              <div className="final-bought">bought in: {formatMoney(player.buyInCents)}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="final-foot">
        <div>{formatResultWhen(ended)}</div>
        <div>{resultMeta(buyInCents, startedAt ?? null, ended)}</div>
      </div>
    </section>
  );
}
