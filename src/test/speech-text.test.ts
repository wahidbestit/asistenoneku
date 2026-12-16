import { describe, expect, it } from "vitest";

import { chunkText, speakableText } from "@/lib/speech-player";

describe("speech text preparation", () => {
  it("strips markdown and links before speaking", () => {
    expect(speakableText("**Halo** [lihat](https://x.com) ya 😊")).toBe("Halo lihat ya");
  });

  it("keeps every TTS chunk within 380 characters without losing text", () => {
    const text = "Ini kalimat yang cukup panjang untuk diuji. ".repeat(40);
    const chunks = chunkText(text);
    expect(chunks.every((c) => c.length <= 380)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, "")).toBe(text.replace(/\s+/g, ""));
  });
});
