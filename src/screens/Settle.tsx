import { useEffect, useState } from "react";
import { countedCents, fullBuyIns, playerInCents, potCents, seatsFromGame } from "../lib/game";
import { Leaderboard } from "./Leaderboard";
import { FamiliesSheet } from "./Families";
import { formatMoney, formatSigned, formatStake, isRealMoney } from "../lib/money";
import { bankPayments, familySubtitle, settleWithFamilies, settlementForShare, settlementSummary, tablePayments, type FamilyGroup, type Payment } from "../lib/settle";
import { ensureFamiliesSuggested, goToStep, saveGame, showFlash, togglePaidPayment, useApp } from "../store";
import { Avatar, Check, Nav, PlayMoneyBar, Stepper } from "../ui";

export function SettleScreen() {
  const app = useApp();
  const { game } = app;
  const chips = game.chips ?? [];
  const [familiesOpen, setFamiliesOpen] = useState(false);
  const seats = seatsFromGame(game, chips);
  const families = game.families ?? [];
  const result = settleWithFamilies(seats, families);
  const even = result.groups.filter((group) => group.even);
  const pot = potCents(game);
  const counted = countedCents(game, chips);
  const balanced = counted === pot;
  const realMoney = isRealMoney(game);
  const table = tablePayments(result);
  const bank = bankPayments(result);
  const cashIn = result.collectedCents + result.receivedCents;
  const cashOut = result.paidOutCents;

  useEffect(() => {
    ensureFamiliesSuggested();
  }, []);

  async function share() {
    const text = settlementSummary({
      buyInCents: game.buyInCents,
      sbCents: game.sbCents,
      bbCents: game.bbCents,
      when: "Tonight",
      settlement: result,
    });
    try {
      if (navigator.share) {
        await navigator.share({ title: "Home Game", text });
        return;
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showFlash("Summary copied");
    } catch {
      showFlash("Couldn't share the summary");
    }
  }

  return (
    <>
      <Nav
        title={realMoney ? "Settle Up" : "Final results"}
        right={
          <button type="button" className="navbtn" onClick={() => void share()}>
            Share
          </button>
        }
      />
      <Stepper step={5} onBack={(n) => n === 4 && goToStep("count")} />
      {!realMoney && <PlayMoneyBar realMoney={false} />}

      {realMoney && <button type="button" className="btn sec2" data-testid="group-families" onClick={() => setFamiliesOpen(true)} style={{ margin: "4px 0 12px" }}>
        {families.length ? `Families · ${families.length}` : "Group into families"}
      </button>}
      {realMoney && families.length > 0 && (
        <p className="help" style={{ marginTop: -4 }}>
          {families.map((family) => family.name).join(" · ")} settle as one payment each.
        </p>
      )}

      {balanced ? (
        <div className="banner good">
          <Check />
          <div>Balanced · all {formatStake(pot, realMoney)} of chips counted</div>
        </div>
      ) : (
        <div className="banner warn">
          <div className="warn-dot">!</div>
          <div>
            Count is {formatStake(Math.abs(pot - counted), realMoney)} {counted < pot ? "short" : "over"}. Go back and fix it before saving.
          </div>
        </div>
      )}

      {realMoney && (table.length > 0 || even.length > 0) && (
        <>
          <div className="sec">
            <span>Players pay each other</span>
            <b className="quiet">no cash</b>
          </div>
          <div className="card">
            {even.map((group) => (
              <EvenRow key={group.id} group={group} color={memberColor(group.members[0]?.id, game.players)} />
            ))}
            {table.map((p) => (
              <PayRow key={p.id} payment={p} color={colorFor(p, game.players, result.groups)} paid={!!game.paid[p.id]} subtitle={subtitleFor(p, seats, result.groups)} onToggle={() => togglePaidPayment(p.id)} />
            ))}
          </div>
        </>
      )}

      {realMoney && <div className="sec">
        <span>Cash from the bank (you)</span>
        <b className="quiet">{seats.some((s) => s.paidCash) ? "paid cash" : "the drawer"}</b>
      </div>}
      {realMoney && <div className="card">
        {bank.map((p) => (
          <PayRow
            key={p.id}
            payment={p}
            color={colorFor(p, game.players, result.groups)}
            paid={!!game.paid[p.id]}
            accent={p.kind === "cash-out"}
            subtitle={subtitleFor(p, seats, result.groups)}
            onToggle={() => togglePaidPayment(p.id)}
          />
        ))}
        {result.bustedCash.map((b) => (
          <div className="row" key={b.id} style={{ minHeight: 48 }}>
            <div className="grow t2" style={{ margin: 0 }}>
              {b.name} cashed out $0.00 — the bank keeps the {formatMoney(b.buyInCents)} buy-in.
            </div>
          </div>
        ))}
        <div className="row bankline">
          <div className="grow t2" style={{ margin: 0, fontSize: 13 }}>
            Bank: cash in {formatMoney(cashIn)} {"\u2212"} cash out {formatMoney(cashOut)}
          </div>
          <div style={{ color: result.bankDeltaCents === 0 ? "var(--acc)" : "var(--amber)", fontWeight: 800, fontSize: 14 }}>
            {result.bankDeltaCents === 0 ? "Even ✓" : formatSigned(result.bankDeltaCents)}
          </div>
        </div>
      </div>}

      <Leaderboard
        buyInCents={game.buyInCents}
        startedAt={game.startedAt ? new Date(game.startedAt) : null}
        endedAt={game.endedAt ? new Date(game.endedAt) : new Date()}
        players={game.players.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          buyInCents: playerInCents(p, game.buyInCents, game.rebuys),
          finalCents: seats.find((s) => s.id === p.id)?.finalCents ?? 0,
          buyIns: fullBuyIns(p, game.buyInCents, game.rebuys),
          joinedLate: !!p.joinedAt,
          cashedOutAt: p.cashedOutAt ?? null,
        }))}
        settlement={settlementForShare(realMoney, result)}
        playMoney={!realMoney}
      />

      <div className="dock">
        <button type="button" className="btn" data-testid="save" disabled={!balanced || (realMoney && result.bankDeltaCents !== 0)} onClick={() => saveGame()}>
          Save Game to Standings
        </button>
      </div>
      {familiesOpen && (
        <FamiliesSheet players={game.players} families={families} saved={app.rosterFamilies} onClose={() => setFamiliesOpen(false)} />
      )}
    </>
  );
}

function subtitleFor(p: Payment, seats: { id: string; buyInCents: number; finalCents: number }[], groups: FamilyGroup[]): string {
  const group = groups.find((item) => item.id === p.fromId || item.id === p.toId);
  if (group) return familySubtitle(group);
  if (p.kind === "table") return "Fewest payments";
  if (p.kind === "cash-out") {
    const seat = seats.find((s) => s.id === p.toId);
    return `Chips ${formatMoney(p.amountCents)} · paid in ${formatMoney(seat?.buyInCents ?? 0)}`;
  }
  if (p.fromId === "bank") return "From the cash side";
  return "Owes the bank";
}

function colorFor(payment: Payment, players: { id: string; color: string }[], groups: FamilyGroup[]): string {
  const id = payment.fromId === "bank" ? payment.toId : payment.fromId;
  return memberColor(groups.find((group) => group.id === id)?.members[0]?.id ?? id, players);
}

function memberColor(id: string | undefined, players: { id: string; color: string }[]): string {
  return players.find((p) => p.id === id)?.color ?? "#8ea59b";
}

function EvenRow({ group, color }: { group: FamilyGroup; color: string }) {
  return (
    <div className="row" style={{ minHeight: 64 }}>
      <Avatar name={group.name} color={color} />
      <div className="grow">
        <div className="t1" style={{ fontSize: 16.5 }}>
          {group.name}
        </div>
        <div className="t2">{familySubtitle(group)}</div>
      </div>
      <div className="money" style={{ fontWeight: 800, color: "var(--acc)" }}>
        Even
      </div>
    </div>
  );
}

function PayRow({
  payment,
  color,
  paid,
  subtitle,
  accent,
  onToggle,
}: {
  payment: Payment;
  color: string;
  paid: boolean;
  subtitle: string;
  accent?: boolean;
  onToggle: () => void;
}) {
  const who = payment.fromId === "bank" ? payment.toName : payment.fromName;
  return (
    <div className="row" style={{ minHeight: 64 }}>
      <Avatar name={who} color={color} />
      <div className="grow">
        <div className="t1" style={{ fontSize: 16.5, whiteSpace: "normal" }}>
          <b>{payment.fromName}</b> pays <b>{payment.toName}</b>
        </div>
        <div className="t2 money">{subtitle}</div>
      </div>
      <div>
        <div className="money pay-amt" style={{ color: accent ? "var(--acc)" : undefined }}>
          {formatMoney(payment.amountCents)}
        </div>
        {payment.kind === "cash-out" && <div className="cashword">cash</div>}
      </div>
      <button type="button" className="circle" aria-label={paid ? "Mark unpaid" : "Mark paid"} onClick={onToggle} style={paid ? { borderColor: "transparent" } : undefined}>
        {paid && <Check size={28} />}
      </button>
    </div>
  );
}
