import { describe, expect, it } from "vitest";
import { countPrompt, parseChipCountResponse, type VisionChip } from "./vision";

const chips: VisionChip[] = [
  { id: "white", name: "White", label: 1, valueCents: 1, rim: "#f2f2ee" },
  { id: "red", name: "Red", label: 5, valueCents: 5, rim: "#d8323c" },
  { id: "green", name: "Green", label: 25, valueCents: 25, rim: "#0f5a52" },
  { id: "pink", name: "Pink", label: 500, valueCents: 500, rim: "#e0359b" },
];

describe("photo count parsing", () => {
  it("reads JSON, including a fenced reply", () => {
    const text = '```json\n{"counts":{"white":10,"red":3,"green":1,"pink":1},"notes":"blue is hidden"}\n```';
    const read = parseChipCountResponse(text, chips);
    expect(read.counts).toEqual({ white: 10, red: 3, green: 1, pink: 1 });
    expect(read.notes).toBe("blue is hidden");
  });

  it("matches names when the model skips ids, and drops unknown colors", () => {
    const text = '{"counts":{"White":4,"Red":2,"orange":9,"pink":0},"notes":""}';
    const read = parseChipCountResponse(text, chips);
    expect(read.counts.white).toBe(4);
    expect(read.counts.red).toBe(2);
    expect(read.counts.green).toBe(0);
    expect(read.counts.pink).toBe(0);
    expect(read.counts).not.toHaveProperty("orange");
  });

  it("rejects a negative count and rounds a fractional one", () => {
    const text = '{"counts":{"white":-2,"red":3.4,"green":"2"}}';
    const read = parseChipCountResponse(text, chips);
    expect(read.counts.white).toBe(0);
    expect(read.counts.red).toBe(3);
    expect(read.counts.green).toBe(2);
  });

  it("throws a friendly error on garbage", () => {
    expect(() => parseChipCountResponse("I see some chips", chips)).toThrow(/couldn't read/);
  });

  it("tells the model the chip set", () => {
    const prompt = countPrompt(chips);
    expect(prompt).toContain("White");
    expect(prompt).toContain("printed 500");
    expect(prompt).toContain("#e0359b");
    expect(prompt).toContain('"counts"');
  });
});
