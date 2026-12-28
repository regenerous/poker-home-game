import { blindSetupLine, formatMoney, formatSigned } from "./money";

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

/** Players who settle as one party. Member ids are seat ids for this game. */
export type Family = {
  id: string;
  name: string;
  memberIds: string[];
};

export type FamilyGroup = {
  id: string;
  name: string;
  netCents: number;
  members: { id: string; name: string; netCents: number; paidCash: boolean }[];
  /** No cash has to move for this family. */
  even: boolean;
  /** Cash buy-ins already in the bank when the family still owes more than that. */
  prepaidCents: number;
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
  /** Families of two or more. Individuals are not listed here. */
  groups: FamilyGroup[];
  /** Cash players who finished with no chips. The bank keeps their buy-in. */
  bustedCash: { id: string; name: string; buyInCents: number }[];
};

const BANK = "bank";

export function netCents(seat: Pick<Seat, "buyInCents" | "finalCents">): number {
  return seat.finalCents - seat.buyInCents;
}

type Party = {
  id: string;
  name: string;
  paidCash: boolean;
  /** Amount the book algorithm should settle. Equals the game net, except a mixed family that still owes: they only pay what the prepaid cash doesn't cover. */
  flowCents: number;
  netCents: number;
  collectedCents: number;
  /** What the bank pays this party now. Cash parties only. */
  payoutCents: number;
  members: FamilyGroup["members"];
  prepaidCents: number;
};

export function settle(seats: Seat[]): Settlement {
  return settleWithFamilies(seats, []);
}

/**
 * Same settlement as `settle`, after collapsing each family into one party.
 *
 * A family of book players is one book party whose net is the sum, so the
 * fewest-payment pass treats them as a single person.
 *
 * A family that paid any cash up front is one cash party when the bank owes
 * them (chip stacks plus book wins, minus book losses). The bank pays that
 * once. When they still owe after the cash already in the drawer, they are a
 * book party for the remainder only, and the prepaid buy-ins stay in the bank.
 * Either way the family has one payment, and the drawer still balances.
 */
export function settleWithFamilies(seats: Seat[], families: Family[]): Settlement {
  const nets = seats.map((s) => ({
    id: s.id,
    name: s.name,
    netCents: netCents(s),
    paidCash: s.paidCash,
  }));
  const parties = buildParties(seats, families);
  const book = parties.filter((p) => !p.paidCash);
  const cash = parties.filter((p) => p.paidCash);
  const bookNet = book.reduce((s, p) => s + p.flowCents, 0);

  const flowParties: { id: string; name: string; netCents: number }[] = book.map((p) => ({
    id: p.id,
    name: p.name,
    netCents: p.flowCents,
  }));
  // The bank joins the non-cash table only for the amount the groups don't
  // offset. A zero target would add no payments, so we still include it when
  // the book doesn't balance internally — including an all-cash or all-book
  // game whose chip count is off.
  if (bookNet !== 0 || book.length === 0) {
    flowParties.push({ id: BANK, name: "Bank", netCents: -bookNet });
  }

  const flow = minCashFlow(flowParties);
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
  for (const party of cash) {
    if (party.payoutCents > 0) {
      payments.push({
        id: `cash-out:${party.id}`,
        kind: "cash-out",
        fromId: BANK,
        toId: party.id,
        fromName: "Bank",
        toName: party.name,
        amountCents: party.payoutCents,
      });
    } else if (party.collectedCents > 0) {
      bustedCash.push({ id: party.id, name: party.name, buyInCents: party.collectedCents });
    }
  }

  const collectedCents = parties.reduce((s, p) => s + p.collectedCents, 0);
  const receivedCents = payments
    .filter((p) => p.toId === BANK)
    .reduce((s, p) => s + p.amountCents, 0);
  const paidOutCents = payments
    .filter((p) => p.fromId === BANK)
    .reduce((s, p) => s + p.amountCents, 0);

  const involved = new Set<string>();
  for (const payment of payments) {
    involved.add(payment.fromId);
    involved.add(payment.toId);
  }
  for (const busted of bustedCash) involved.add(busted.id);

  const groups: FamilyGroup[] = parties
    .filter((p) => p.members.length > 1)
    .map((p) => ({
      id: p.id,
      name: p.name,
      netCents: p.netCents,
      members: p.members,
      even: !involved.has(p.id),
      prepaidCents: p.prepaidCents,
    }));

  return {
    payments,
    collectedCents,
    paidOutCents,
    receivedCents,
    bankDeltaCents: collectedCents + receivedCents - paidOutCents,
    nets,
    groups,
    bustedCash,
  };
}

function buildParties(seats: Seat[], families: Family[]): Party[] {
  const byId = new Map(seats.map((seat) => [seat.id, seat]));
  const used = new Set<string>();
  const parties: Party[] = [];
  for (const family of families) {
    const members: Seat[] = [];
    for (const id of family.memberIds) {
      const seat = byId.get(id);
      if (!seat || used.has(seat.id)) continue;
      members.push(seat);
    }
    if (members.length < 2) continue;
    for (const seat of members) used.add(seat.id);
    parties.push(partyFrom(family.id, family.name.trim() || "Family", members));
  }
  for (const seat of seats) {
    if (!used.has(seat.id)) parties.push(partyFrom(seat.id, seat.name, [seat]));
  }
  return parties;
}

function partyFrom(id: string, name: string, members: Seat[]): Party {
  const cash = members.filter((m) => m.paidCash);
  const book = members.filter((m) => !m.paidCash);
  const net = members.reduce((s, m) => s + netCents(m), 0);
  const cashBuyIns = cash.reduce((s, m) => s + m.buyInCents, 0);
  const cashFinals = cash.reduce((s, m) => s + m.finalCents, 0);
  const bookNet = book.reduce((s, m) => s + netCents(m), 0);
  const view = members.map((m) => ({ id: m.id, name: m.name, netCents: netCents(m), paidCash: m.paidCash }));
  // Cash still to move tonight: book players settle their whole net now, and
  // cash players are owed the chips they still hold (the buy-in is already in).
  const due = bookNet + cashFinals;
  if (cash.length === 0) {
    return { id, name, paidCash: false, flowCents: net, netCents: net, collectedCents: 0, payoutCents: 0, members: view, prepaidCents: 0 };
  }
  if (book.length === 0 || due >= 0) {
    const payout = book.length === 0 ? cashFinals : due;
    return {
      id,
      name,
      paidCash: true,
      flowCents: net,
      netCents: net,
      collectedCents: cashBuyIns,
      payoutCents: payout,
      members: view,
      prepaidCents: 0,
    };
  }
  return {
    id,
    name,
    paidCash: false,
    flowCents: due,
    netCents: net,
    collectedCents: cashBuyIns,
    payoutCents: 0,
    members: view,
    prepaidCents: cashBuyIns,
  };
}

/** "Mom +$10.00, Dad −$5.00 = +$5.00" */
export function familySubtitle(group: FamilyGroup): string {
  const bits = group.members.map((m) => `${m.name} ${formatSigned(m.netCents)}`).join(", ");
  const line = `${bits} = ${formatSigned(group.netCents)}`;
  if (group.prepaidCents > 0) return `${line} · ${formatMoney(group.prepaidCents)} already in the bank`;
  return line;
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

/** Play-money nights have no settlement to share. */
export function settlementForShare(realMoney: boolean, result: Settlement): { text: string; amount?: string }[] {
  return realMoney ? settlementShareLines(result) : [];
}

/** Lines for the shared results image: who pays whom, then even families. */
export function settlementShareLines(result: Settlement): { text: string; amount?: string }[] {
  const lines: { text: string; amount?: string }[] = result.payments.map((payment) => ({
    text: `${payment.fromName} pays ${payment.toName}${payment.kind === "cash-out" ? " cash" : ""}`,
    amount: formatMoney(payment.amountCents),
  }));
  for (const group of result.groups.filter((item) => item.even)) {
    lines.push({ text: `${group.name} · Even` });
  }
  if (lines.length === 0) lines.push({ text: "Everyone broke even." });
  return lines;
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
    blindSetupLine(opts.buyInCents, opts.sbCents, opts.bbCents),
    "",
  ].filter((l, i) => i !== 1 || l);
  if (!s.payments.length && !s.groups.some((g) => g.even)) lines.push("Everyone broke even.");
  for (const p of s.payments) {
    lines.push(paymentLine(p));
    for (const group of groupsOnPayment(s, p)) lines.push(`  ${familySubtitle(group)}`);
  }
  for (const b of s.bustedCash) {
    lines.push(`${b.name} cashed out $0.00 — the bank keeps the ${formatMoney(b.buyInCents)} buy-in.`);
  }
  for (const group of s.groups) {
    if (!group.even) continue;
    lines.push(`${group.name} · Even`);
    lines.push(`  ${familySubtitle(group)}`);
  }
  lines.push("");
  const grouped = new Set(s.groups.flatMap((g) => g.members.map((m) => m.id)));
  for (const group of s.groups) lines.push(`${group.name} ${formatSigned(group.netCents)}`);
  for (const n of s.nets) {
    if (!grouped.has(n.id)) lines.push(`${n.name} ${formatSigned(n.netCents)}`);
  }
  lines.push("");
  if (s.bankDeltaCents === 0) lines.push("Bank even");
  else lines.push(`Bank ${formatSigned(s.bankDeltaCents)} (chip count is off)`);
  return lines.join("\n");
}

function groupsOnPayment(s: Settlement, payment: Payment): FamilyGroup[] {
  return s.groups.filter((g) => g.id === payment.fromId || g.id === payment.toId);
}
