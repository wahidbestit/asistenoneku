import { describe, expect, it } from "vitest";

import { CHAT_MODELS, VIDEO_MODELS, chatModelOption, videoModelOption } from "@/lib/model-options";
import { CREDIT_COSTS, DAILY_CREDIT_LIMIT, summarizeUsage, wibDayStart } from "@/lib/usage";

describe("daily quota", () => {
  it("gives each account 100 credits per day", () => {
    expect(DAILY_CREDIT_LIMIT).toBe(100);
  });

  it("charges 1 per message, 5 per picture, 5 per call", () => {
    expect(CREDIT_COSTS).toEqual({ pesan: 1, gambar: 5, telepon: 5 });
  });

  it("resets at midnight WIB (17:00 UTC the previous day)", () => {
    expect(wibDayStart(new Date("2026-11-16T02:12:00Z")).toISOString()).toBe("2026-11-15T17:00:00.000Z");
    expect(wibDayStart(new Date("2026-11-16T18:00:00Z")).toISOString()).toBe("2026-11-16T17:00:00.000Z");
  });

  it("never shows negative remaining credits", () => {
    const s = summarizeUsage([{ kind: "video", credits: 50 }, { kind: "video", credits: 60 }]);
    expect(s.used).toBe(110);
    expect(s.remaining).toBe(0);
    expect(s.counts.video).toBe(2);
  });
});

describe("model choices", () => {
  it("prices videos per model: auto 20, Veo 3.1 50, Fast 20, Lite 10", () => {
    expect(Object.fromEntries(VIDEO_MODELS.map((m) => [m.id, m.credits]))).toEqual({
      auto: 20,
      "google/veo-3.1": 50,
      "google/veo-3.1-fast": 20,
      "google/veo-3.1-lite": 10,
    });
  });

  it("falls back to automatic for unknown saved models", () => {
    expect(chatModelOption("evil/model").id).toBe("auto");
    expect(videoModelOption(null).id).toBe("auto");
    expect(CHAT_MODELS[0]!.id).toBe("auto");
  });
});
