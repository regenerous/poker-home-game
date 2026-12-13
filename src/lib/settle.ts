import { formatMoney, formatSigned } from "./money";

/**
 * Settle a home cash game where some players paid the host up front and
 * some are on the book.
 *
 * The host is the bank. Chips are the host's and go back in the box; only
 * cash moves.
 *
 * Cash players already handed the bank their buy-in. At the end the bank
 * pays each of them the cash value of the chips they still hold — not their
 * net. Their profit is that payout minus the buy-in. ("Bank pays Alex
 * $47.00 cash" after Alex bought in for $20.)
 *
 * Non-cash players never put cash in. They settle net winnings among
 * themselves with as few payments as possible: repeatedly match the largest
 * debtor with the largest creditor.
 *
 * The two groups are not always zero-sum on their own. During the game,
 * chips cross the boundary, so one group finishes up exactly what the other
 * finishes down (when the count matches the money in play). The drawer
 * absorbs that difference, otherwise the bank would not end even:
 *
 *   - Non-cash players won money off cash players. The drawer is long — it
 *     collected buy-ins it does not fully pay back — and it pays the
 *     non-cash winners.
 *   - Cash players won chips off non-cash players. The drawer is short — it
 *     owes the cash players more than it collected — and the non-cash losers
 *     pay the drawer.
 *
 * Mechanically the drawer's target on the non-cash side is the opposite of
 * the non-cash group's combined net, and the same greedy settlement runs
 * with the bank as one more party. Cash-player chip payouts are added on
 * top, one per player, in seat order. When every chip is counted,
 * cash in (buy-ins plus anything non-cash players pay the bank) equals
 * cash out (chip payouts plus anything the bank pays non-cash winners).
 */

export type Seat = {
  id: string;
  name: string;
  paidCash: boolean;
  buyInCents: number;
  finalCents: number;
};

export type PaymentKind = "table" | "cash-out" | "bank";

export type Payment = {
  id: string;
  kind: PaymentKind;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  amountCents: number;
};

export type Settlement = {
  payments: Payment[];
  /** Buy-ins the bank collected from cash players. */
  collectedCents: number;
  /** Everything the bank pays out, including transfers to non-cash winners. */
  paidOutCents: number;
  /** Money non-cash players hand the bank to cover a short drawer. */
  receivedCents: number;
  /**
   * collected + received − paidOut.
   * Zero when the counted chips equal the money in play.
   */
  bankDeltaCents: number;
  nets: { id: string; name: string; netCents: number; paidCash: boolean }[];
  /** Cash players who finished with no chips. The bank keeps their buy-in. */
  bustedCash: { id: string; name: string; buyInCents: number }[];
};

const BANK = "bank";

export function netCents(seat: Pick<Seat, "buyInCents" | "finalCents">): number {
  return seat.finalCents - seat.buyInCents;
}

export function settle(seats: Seat[]): Settlement {
  const nets = seats.map((s) => ({
    id: s.id,
    name: s.name,
    netCents: netCents(s),
    paidCash: s.paidCash,
  }));

  const cash = seats.filter((s) => s.paidCash);
  const book = seats.filter((s) => !s.paidCash);
  const bookNet = book.reduce((s, p) => s + netCents(p), 0);

  const parties: { id: string; name: string; netCents: number }[] = book.map((p) => ({
    id: p.id,
    name: p.name,
    netCents: netCents(p),
  }));
  // The bank joins the non-cash table only for the amount the groups don't
  // offset. A zero target would add no payments, so we still include it when
  // the book doesn't balance internally — including an all-cash or all-book
  // game whose chip count is off.
  if (bookNet !== 0 || book.length === 0) {
    parties.push({ id: BANK, name: "Bank", netCents: -bookNet });
  }

  const flow = minCashFlow(parties);
  const payments: Payment[] = [];

  flow.forEach((p, index) => {
    const involvesBank = p.fromId === BANK || p.toId === BANK;
    payments.push({
      id: `${involvesBank ? "bank" : "table"}:${p.fromId}:${p.toId}:${index}`,
      kind: involvesBank ? "bank" : "table",
      ...p,
    });
  });

  const bustedCash: Settlement["bustedCash"] = [];
  for (const seat of cash) {
    if (seat.finalCents > 0) {
      payments.push({
        id: `cash-out:${seat.id}`,
        kind: "cash-out",
        fromId: BANK,
        toId: seat.id,
        fromName: "Bank",
        toName: seat.name,
        amountCents: seat.finalCents,
      });
    } else if (seat.buyInCents > 0) {
      bustedCash.push({ id: seat.id, name: seat.name, buyInCents: seat.buyInCents });
    }
  }

  const collectedCents = cash.reduce((s, p) => s + p.buyInCents, 0);
  const receivedCents = payments
    .filter((p) => p.toId === BANK)
    .reduce((s, p) => s + p.amountCents, 0);
  const paidOutCents = payments
    .filter((p) => p.fromId === BANK)
    .reduce((s, p) => s + p.amountCents, 0);

  return {
    payments,
    collectedCents,
    paidOutCents,
    receivedCents,
    bankDeltaCents: collectedCents + receivedCents - paidOutCents,
    nets,
    bustedCash,
  };
}

/**
 * Fewest payments that realize every party's net. Largest debtor pays the
 * largest creditor, then repeat. At most one payment per party beyond the
 * first, and the count is minimal for a single currency.
 */
export function minCashFlow(
  parties: { id: string; name: string; netCents: number }[],
): Omit<Payment, "id" | "kind">[] {
  const nodes = parties
    .filter((p) => p.netCents !== 0)
    .map((p) => ({ id: p.id, name: p.name, netCents: p.netCents }));
  const payments: Omit<Payment, "id" | "kind">[] = [];
  let guard = 0;
  while (nodes.length > 1 && guard++ < 10000) {
    nodes.sort((a, b) => a.netCents - b.netCents || a.name.localeCompare(b.name));
    const debtor = nodes[0];
    const creditor = nodes[nodes.length - 1];
    if (debtor.netCents >= 0 || creditor.netCents <= 0) break;
    const amount = Math.min(-debtor.netCents, creditor.netCents);
    payments.push({
      fromId: debtor.id,
      toId: creditor.id,
      fromName: debtor.name,
      toName: creditor.name,
      amountCents: amount,
    });
    debtor.netCents += amount;
    creditor.netCents -= amount;
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i].netCents === 0) nodes.splice(i, 1);
    }
  }
  return payments;
}

export function tablePayments(s: Settlement): Payment[] {
  return s.payments.filter((p) => p.kind === "table");
}

export function bankPayments(s: Settlement): Payment[] {
  return s.payments.filter((p) => p.kind !== "table");
}

export function paymentLine(p: Payment): string {
  const cash = p.kind === "cash-out" ? " cash" : "";
  return `${p.fromName} pays ${p.toName} ${formatMoney(p.amountCents)}${cash}`;
}

export function settlementSummary(opts: {
  buyInCents: number;
  sbCents: number;
  bbCents: number;
  settlement: Settlement;
  when?: string;
}): string {
  const { settlement: s } = opts;
  const lines = [
    "Home Game",
    opts.when ?? "",
    `Buy-in ${formatMoney(opts.buyInCents)} · Blinds ${formatMoney(opts.sbCents)}/${formatMoney(opts.bbCents)}`,
    "",
  ].filter((l, i) => i !== 1 || l);
  if (!s.payments.length) lines.push("Everyone broke even.");
  for (const p of s.payments) lines.push(paymentLine(p));
  for (const b of s.bustedCash) {
    lines.push(`${b.name} cashed out $0.00 — the bank keeps the ${formatMoney(b.buyInCents)} buy-in.`);
  }
  lines.push("");
  for (const n of s.nets) lines.push(`${n.name} ${formatSigned(n.netCents)}`);
  lines.push("");
  if (s.bankDeltaCents === 0) lines.push("Bank even");
  else lines.push(`Bank ${formatSigned(s.bankDeltaCents)} (chip count is off)`);
  return lines.join("\n");
}
