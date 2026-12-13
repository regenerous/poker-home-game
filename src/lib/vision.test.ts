import { describe, expect, it } from "vitest";
import { buildCountRequest, countPrompt, effectivePhotoProxy, parseChipCountResponse, resolveCountEndpoint, type VisionChip } from "./vision";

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
    expect(request.body.model).toBe("grok-4.7");
    expect(request.body.messages[1].content[0]).toMatchObject({ type: "image_url" });
  });

  it("tells the model the chip set", () => {
    const prompt = countPrompt(chips);
    expect(prompt).toContain("White");
    expect(prompt).toContain("printed 500");
    expect(prompt).toContain("#e0359b");
    expect(prompt).toContain('"counts"');
  });
});
