import { describe, expect, it } from "vitest";
import { bankPayments, familySubtitle, netCents, paymentLine, settle, settleWithFamilies, settlementSummary, tablePayments, type Family, type Seat } from "./settle";

/**
 * The approved night:
 *   Hugo  no cash, in $40, out $62.50, net +$22.50
 *   Mom   no cash, in $20, out $10.00, net −$10.00
 *   Dad   no cash, in $20, out $7.50,  net −$12.50
 *   Alex  cash,    in $20, out $47.00, net +$27.00
 *   Sam   cash,    in $40, out $13.00, net −$27.00
 */
const SAMPLE: Seat[] = [
  { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 4000, finalCents: 6250 },
  { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 1000 },
  { id: "dad", name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 750 },
  { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 4700 },
  { id: "sam", name: "Sam", paidCash: true, buyInCents: 4000, finalCents: 1300 },
];

describe("settlement", () => {
  it("reproduces the sample night and leaves the bank even", () => {
    for (const seat of SAMPLE) {
      expect(netCents(seat)).toBe(seat.finalCents - seat.buyInCents);
    }
    const nets = SAMPLE.map(netCents);
    expect(nets.reduce((s, n) => s + n, 0)).toBe(0);

    const result = settle(SAMPLE);
    expect(tablePayments(result).map(paymentLine)).toEqual([
      "Dad pays Hugo $12.50",
      "Mom pays Hugo $10.00",
    ]);
    expect(bankPayments(result).map(paymentLine)).toEqual([
      "Bank pays Alex $47.00 cash",
      "Bank pays Sam $13.00 cash",
    ]);
    expect(result.collectedCents).toBe(6000);
    expect(result.paidOutCents).toBe(6000);
    expect(result.receivedCents).toBe(0);
    expect(result.bankDeltaCents).toBe(0);

    const summary = settlementSummary({
      buyInCents: 2000,
      sbCents: 10,
      bbCents: 25,
      settlement: result,
    });
    expect(summary).toContain("Dad pays Hugo $12.50");
    expect(summary).toContain("Mom pays Hugo $10.00");
    expect(summary).toContain("Bank pays Alex $47.00 cash");
    expect(summary).toContain("Bank pays Sam $13.00 cash");
    expect(summary).toContain("Bank even");
  });

  it("sends non-cash losses to the bank when cash players won the chips", () => {
    // Hugo (book) lost $10 to Alex (cash). Alex's stack is $30 after a $20 buy-in.
    // The drawer collected $20 and owes Alex $30, so Hugo pays the bank $10.
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 1000 },
      { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 3000 },
    ];
    const result = settle(seats);
    expect(tablePayments(result)).toEqual([]);
    expect(bankPayments(result).map(paymentLine)).toEqual([
      "Hugo pays Bank $10.00",
      "Bank pays Alex $30.00 cash",
    ]);
    expect(result.bankDeltaCents).toBe(0);
    expect(result.collectedCents + result.receivedCents).toBe(result.paidOutCents);
  });

  it("pays non-cash winners from the drawer when they beat the cash players", () => {
    // Hugo won $15 off Alex. Alex bought in for $20 and has $5 left.
    // Drawer collected $20, returns $5 to Alex, and pays Hugo the $15 he won.
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 3500 },
      { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 500 },
    ];
    const result = settle(seats);
    expect(bankPayments(result).map(paymentLine)).toEqual([
      "Bank pays Hugo $15.00",
      "Bank pays Alex $5.00 cash",
    ]);
    expect(result.bankDeltaCents).toBe(0);
  });

  it("splits a book loss between a book winner and the bank", () => {
    // Mom owes $15. Hugo (book) is up $10, Alex (cash) is up $5.
    // Mom pays Hugo $10 and the bank $5. The bank pays Alex his $25 stack
    // after collecting a $20 buy-in.
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 500 },
      { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 2500 },
    ];
    const result = settle(seats);
    expect(tablePayments(result).map(paymentLine)).toEqual(["Mom pays Hugo $10.00"]);
    expect(bankPayments(result).map(paymentLine)).toEqual([
      "Mom pays Bank $5.00",
      "Bank pays Alex $25.00 cash",
    ]);
    expect(result.bankDeltaCents).toBe(0);
    expect(result.nets.reduce((s, n) => s + n.netCents, 0)).toBe(0);
  });

  it("settles an all-cash table entirely through the bank", () => {
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: true, buyInCents: 2000, finalCents: 3500 },
      { id: "mom", name: "Mom", paidCash: true, buyInCents: 2000, finalCents: 500 },
    ];
    const result = settle(seats);
    expect(tablePayments(result)).toEqual([]);
    expect(bankPayments(result).map(paymentLine)).toEqual([
      "Bank pays Hugo $35.00 cash",
      "Bank pays Mom $5.00 cash",
    ]);
    expect(result.collectedCents).toBe(4000);
    expect(result.paidOutCents).toBe(4000);
    expect(result.bankDeltaCents).toBe(0);
  });

  it("settles an all-book table with no bank cash", () => {
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 1000 },
    ];
    const result = settle(seats);
    expect(tablePayments(result).map(paymentLine)).toEqual(["Mom pays Hugo $10.00"]);
    expect(bankPayments(result)).toEqual([]);
    expect(result.collectedCents).toBe(0);
    expect(result.bankDeltaCents).toBe(0);
  });

  it("keeps the bank short by the counting error instead of inventing cash", () => {
    // Chips counted $1 over the money in play. Books cannot close.
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 2100 },
      { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 2000 },
    ];
    const result = settle(seats);
    expect(result.bankDeltaCents).toBe(-100);
  });

  it("notes a cash player who busted", () => {
    const seats: Seat[] = [
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 4000 },
      { id: "alex", name: "Alex", paidCash: true, buyInCents: 2000, finalCents: 0 },
    ];
    const result = settle(seats);
    expect(result.bustedCash).toEqual([{ id: "alex", name: "Alex", buyInCents: 2000 }]);
    expect(bankPayments(result).map(paymentLine)).toEqual(["Bank pays Hugo $20.00"]);
    expect(result.bankDeltaCents).toBe(0);
  });

  it("uses the fewest payments among three book players", () => {
    const seats: Seat[] = [
      { id: "a", name: "Ann", paidCash: false, buyInCents: 2000, finalCents: 5000 },
      { id: "b", name: "Ben", paidCash: false, buyInCents: 2000, finalCents: 500 },
      { id: "c", name: "Cam", paidCash: false, buyInCents: 2000, finalCents: 500 },
    ];
    const result = settle(seats);
    // Two debtors, one creditor: two payments, not three.
    expect(tablePayments(result)).toHaveLength(2);
    expect(tablePayments(result).every((p) => p.toName === "Ann")).toBe(true);
    const moved = tablePayments(result).reduce((s, p) => s + p.amountCents, 0);
    expect(moved).toBe(3000);
  });
});

const SMITH: Family = { id: "smith", name: "Smith family", memberIds: ["mom", "dad"] };

describe("family settlement", () => {
  it("sums a family of winners and losers into one payment", () => {
    const seats: Seat[] = [
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "dad", name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 1500 },
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 1500 },
    ];
    const result = settleWithFamilies(seats, [SMITH]);
    expect(tablePayments(result).map(paymentLine)).toEqual(["Hugo pays Smith family $5.00"]);
    expect(bankPayments(result)).toEqual([]);
    expect(result.bankDeltaCents).toBe(0);
    expect(result.nets.reduce((s, n) => s + n.netCents, 0)).toBe(0);
    expect(result.groups[0].even).toBe(false);
    expect(familySubtitle(result.groups[0])).toBe("Mom +$10.00, Dad \u2212$5.00 = +$5.00");
    expect(settlementSummary({ buyInCents: 2000, sbCents: 10, bbCents: 25, settlement: result })).toContain(
      "Mom +$10.00, Dad \u2212$5.00 = +$5.00",
    );
  });

  it("pays a family that entirely wins with one transfer", () => {
    const seats: Seat[] = [
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "dad", name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 2500 },
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 500 },
    ];
    const result = settleWithFamilies(seats, [SMITH]);
    expect(tablePayments(result).map(paymentLine)).toEqual(["Hugo pays Smith family $15.00"]);
    expect(result.bankDeltaCents).toBe(0);
    expect(familySubtitle(result.groups[0])).toBe("Mom +$10.00, Dad +$5.00 = +$15.00");
  });

  it("nets mixed cash and book members into one bank payment", () => {
    // Mom +$10 book, Dad −$5 book, Sam −$2 cash (put $20 in, holds $18).
    // Family net +$3. The bank already holds Sam's $20 and owes the household
    // $23: Sam's chips plus the family's $3 win. Hugo, down $3, pays the bank.
    const seats: Seat[] = [
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "dad", name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 1500 },
      { id: "sam", name: "Sam", paidCash: true, buyInCents: 2000, finalCents: 1800 },
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 1700 },
    ];
    const result = settleWithFamilies(seats, [{ id: "smith", name: "Smith family", memberIds: ["mom", "dad", "sam"] }]);
    expect(result.payments.map(paymentLine)).toEqual([
      "Hugo pays Bank $3.00",
      "Bank pays Smith family $23.00 cash",
    ]);
    expect(result.payments.some((p) => /Mom|Dad|Sam/.test(p.fromName) || /Mom|Dad|Sam/.test(p.toName))).toBe(false);
    expect(result.bankDeltaCents).toBe(0);
    expect(result.collectedCents + result.receivedCents).toBe(result.paidOutCents);
    expect(result.nets.reduce((s, n) => s + n.netCents, 0)).toBe(0);
    expect(familySubtitle(result.groups[0])).toBe("Mom +$10.00, Dad \u2212$5.00, Sam \u2212$2.00 = +$3.00");
  });

  it("charges a mixed family only what the prepaid cash does not cover", () => {
    // Mom −$30 book, Sam +$5 cash (put $20 in, holds $25). Family net −$25.
    // $20 is already in the bank, so the family pays $5 and the bank pays Hugo the rest.
    const seats: Seat[] = [
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 4000, finalCents: 1000 },
      { id: "sam", name: "Sam", paidCash: true, buyInCents: 2000, finalCents: 2500 },
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 4500 },
    ];
    const result = settleWithFamilies(seats, [{ id: "smith", name: "Smith family", memberIds: ["mom", "sam"] }]);
    expect(result.payments.map(paymentLine)).toEqual([
      "Bank pays Hugo $20.00",
      "Smith family pays Hugo $5.00",
    ]);
    expect(result.bankDeltaCents).toBe(0);
    expect(result.nets.reduce((s, n) => s + n.netCents, 0)).toBe(0);
    expect(familySubtitle(result.groups[0])).toContain("already in the bank");
  });

  it("shows Even and no payment when a family nets to zero", () => {
    const seats: Seat[] = [
      { id: "mom", name: "Mom", paidCash: false, buyInCents: 2000, finalCents: 3000 },
      { id: "dad", name: "Dad", paidCash: false, buyInCents: 2000, finalCents: 1000 },
      { id: "hugo", name: "Hugo", paidCash: false, buyInCents: 2000, finalCents: 2000 },
    ];
    const result = settleWithFamilies(seats, [SMITH]);
    expect(result.payments).toEqual([]);
    expect(result.groups[0].even).toBe(true);
    expect(result.groups[0].netCents).toBe(0);
    expect(result.bankDeltaCents).toBe(0);
    const summary = settlementSummary({ buyInCents: 2000, sbCents: 10, bbCents: 25, settlement: result });
    expect(summary).toContain("Smith family · Even");
    expect(summary).toContain("Mom +$10.00, Dad \u2212$10.00 = $0.00");
  });
});
