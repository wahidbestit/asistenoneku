import { createParser } from "eventsource-parser";

import { apiError, getAccessToken } from "./auth-token";

/** Remove markdown, links and emoji so the voice reads clean sentences. */
export function speakableText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " (kode) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/[*_~>|#]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function chunkText(text: string, max = 380) {
  const sentences = text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if ((current + sentence).length > max && current) {
      chunks.push(current.trim());
      current = "";
    }
    if (sentence.length > max) {
      for (let i = 0; i < sentence.length; i += max) chunks.push(sentence.slice(i, i + max).trim());
    } else current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

function decodePCM(pending: Uint8Array, incoming: Uint8Array) {
  const bytes = new Uint8Array(pending.length + incoming.length);
  bytes.set(pending);
  bytes.set(incoming, pending.length);
  const usable = bytes.length - (bytes.length % 2);
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(usable / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return { samples, pending: bytes.slice(usable) };
}

/**
 * Streams TTS for each chunk in order and plays it, reporting a 0..1 output level.
 * Abort the signal to stop immediately.
 */
export async function speak(
  text: string,
  voice: string,
  opts: { signal: AbortSignal; onLevel?: (level: number) => void; onStart?: () => void },
) {
  const clean = speakableText(text);
  if (!clean) return;
  const context = new AudioContext({ sampleRate: 24000 });
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  analyser.connect(context.destination);
  const data = new Uint8Array(analyser.fftSize);
  const sources = new Set<AudioBufferSourceNode>();
  let raf = 0;
  const meter = () => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += ((v - 128) / 128) ** 2;
    opts.onLevel?.(Math.min(1, Math.sqrt(sum / data.length) * 4));
    raf = requestAnimationFrame(meter);
  };
  const stopAll = () => {
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
  };
  opts.signal.addEventListener("abort", stopAll, { once: true });
  let started = false;
  try {
    if (context.state === "suspended") await context.resume();
    raf = requestAnimationFrame(meter);
    const token = await getAccessToken();
    let playhead = 0;
    let lastEnded: Promise<void> = Promise.resolve();
    for (const chunk of chunkText(clean)) {
      opts.signal.throwIfAborted();
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: chunk, voice }),
        signal: opts.signal,
      });
      if (!response.ok || !response.body) throw await apiError(response, "Suara gagal diputar.");
      let pending = new Uint8Array(0);
      let completed = false;
      let streamError: Error | null = null;
      const parser = createParser({
        onEvent(event) {
          let payload: { type?: string; audio?: string; error?: unknown };
          try {
            payload = JSON.parse(event.data);
          } catch {
            return;
          }
          if (payload.type === "error" || payload.error) {
            streamError = new Error("Suara gagal dibuat.");
            return;
          }
          if (payload.type === "speech.audio.done") {
            completed = true;
            return;
          }
          if (payload.type !== "speech.audio.delta" || !payload.audio) return;
          const decoded = decodePCM(pending, Uint8Array.from(atob(payload.audio), (c) => c.charCodeAt(0)));
          pending = new Uint8Array(decoded.pending);
          if (!decoded.samples.length || opts.signal.aborted) return;
          const buffer = context.createBuffer(1, decoded.samples.length, 24000);
          buffer.copyToChannel(decoded.samples, 0);
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(analyser);
          sources.add(source);
          lastEnded = new Promise<void>((resolve) => {
            source.onended = () => {
              sources.delete(source);
              resolve();
            };
          });
          playhead = Math.max(playhead, context.currentTime + 0.05);
          source.start(playhead);
          playhead += buffer.duration;
          if (!started) {
            started = true;
            opts.onStart?.();
          }
        },
      });
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          parser.feed(next.value);
        }
      } finally {
        reader.releaseLock();
      }
      if (streamError) throw streamError;
      if (!completed) throw new Error("Suara terputus.");
    }
    await lastEnded;
  } finally {
    opts.signal.removeEventListener("abort", stopAll);
    cancelAnimationFrame(raf);
    stopAll();
    opts.onLevel?.(0);
    await context.close().catch(() => undefined);
  }
}
