import { describe, expect, it } from "vitest";
import { buildCountRequest, countPrompt, effectivePhotoProxy, estimateCents, formatPhotoCost, parseChipCountResponse, resolveCountEndpoint, type VisionChip } from "./vision";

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

  it("posts the live worker URL with the key in X-Api-Key", () => {
    const live = "https://poker-home-game-proxy.regenerous.workers.dev/count-chips";
    expect(effectivePhotoProxy("", live)).toBe(live);
    expect(effectivePhotoProxy("  https://example.test/count-chips  ", live)).toBe("https://example.test/count-chips");
    expect(resolveCountEndpoint(live)).toBe(live);
    expect(resolveCountEndpoint("https://poker-home-game-proxy.regenerous.workers.dev")).toBe(live);
    expect(resolveCountEndpoint("")).toBeNull();

    const request = buildCountRequest({
      endpoint: live,
      apiKey: "test-key",
      dataUrl: "data:image/jpeg;base64,aaaa",
      chips,
    });
    expect(request.method).toBe("POST");
    expect(request.headers["X-Api-Key"]).toBe("test-key");
    expect(request.headers["Content-Type"]).toBe("application/json");
    expect(request.body.model).toBe("grok-4.3");
    expect(request.body.reasoning_effort).toBe("low");
    expect(request.body.max_tokens).toBe(512);
    expect(request.body.messages[1].content[0]).toMatchObject({
      type: "image_url",
      image_url: { detail: "high" },
    });
  });

  it("tells the model the chip set", () => {
    const prompt = countPrompt(chips);
    expect(prompt).toContain("White");
    expect(prompt).toContain("printed 500");
    expect(prompt).toContain("#e0359b");
    expect(prompt).toContain('"counts"');
    expect(prompt).toContain("side edges");
    expect(prompt).toContain("top face");
    expect(prompt).toContain("50 is not 5");
  });

  it("keeps an edge count separate from the total and flags unknown labels", () => {
    const text = '{"stacks":[{"id":"pink","edges":4}],"counts":{"pink":5,"7":2},"confidence":0.6}';
    const read = parseChipCountResponse(text, chips);
    expect(read.counts.pink).toBe(5);
    expect(read.stacks).toEqual([{ id: "pink", edges: 4, count: 4 }]);
    expect(read.flagged).toContain("7");
    expect(read.confidence).toBe(0.6);
  });

  it("prices a photo from token counts", () => {
    // 1,000 input + 1,000 output on grok-4.3: $0.00125 + $0.0025 = 0.375¢
    const cents = estimateCents("grok-4.3", 1000, 1000);
    expect(cents).toBeCloseTo(0.375, 5);
    expect(formatPhotoCost(0.375)).toBe("~0.4¢");
  });
});
