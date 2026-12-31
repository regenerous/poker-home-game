import { formatResultWhen, leaderboardShareText, rankMarker, rankPlayers, resultDetail, resultMeta, type BoardPlayer } from "../lib/leaderboard";
import { formatSignedStake, formatStake } from "../lib/money";
import { paintLeaderboard, SHARE_SCALE, SHARE_W, shareBoardHeight, type ShareLine } from "../lib/share-board";
import { showFlash } from "../store";

export async function shareText(text: string) {
  try {
    if (navigator.share) {
      await navigator.share({ title: "Home Game • Final Results", text });
      return;
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showFlash("Rankings copied");
  } catch {
    showFlash("Couldn't share the results");
  }
}

export function Leaderboard({
  players,
  buyInCents,
  startedAt,
  endedAt,
  settlement = [],
  playMoney = false,
  netsOnly = false,
}: {
  players: BoardPlayer[];
  buyInCents: number;
  startedAt?: Date | null;
  endedAt?: Date | null;
  settlement?: ShareLine[];
  playMoney?: boolean;
  netsOnly?: boolean;
}) {
  const ranked = rankPlayers(players);
  const ended = endedAt ?? new Date();

  async function shareBoard() {
    const when = formatResultWhen(ended);
    const text = leaderboardShareText(players, when);
    const height = shareBoardHeight(ranked.length, settlement.length);
    const canvas = document.createElement("canvas");
    canvas.width = SHARE_W * SHARE_SCALE;
    canvas.height = height * SHARE_SCALE;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      await shareText(text);
      return;
    }
    ctx.scale(SHARE_SCALE, SHARE_SCALE);
    paintLeaderboard(ctx, players, ended, buyInCents, startedAt ?? null, playMoney ? [] : settlement, playMoney, netsOnly);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      await shareText(text);
      return;
    }
    const file = new File([blob], "home-game.png", { type: "image/png" });
    const title = "Home Game • Final Results";
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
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
    showFlash("Results image saved");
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
        {playMoney && <div className="play-badge" style={{ margin: "0 0 8px" }}>Play money</div>}
        {ranked.map((player) => (
          <div className="final-row" key={player.id}>
            <div className={player.rank <= 3 ? "final-rank medal" : "final-rank num"} aria-label={`Place ${player.rank}`}>
              {rankMarker(player.rank)}
            </div>
            <div className="grow">
              <div className="final-name">{player.name}</div>
              <div className="final-sub">{netsOnly ? "Entered by hand" : resultDetail(player)}</div>
            </div>
            <div className="final-money">
              <div className={player.netCents >= 0 ? "final-net pos" : "final-net neg"}>{formatSignedStake(player.netCents)}</div>
              {!netsOnly && <div className="final-bought">bought in: {formatStake(player.buyInCents)}</div>}
            </div>
          </div>
        ))}
      </div>
      <div className="final-foot">
        <div>{formatResultWhen(ended)}</div>
        <div>{netsOnly ? "Entered by hand" : resultMeta(buyInCents, startedAt ?? null, ended)}</div>
      </div>
    </section>
  );
}
