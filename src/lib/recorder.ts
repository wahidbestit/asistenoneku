import { createParser } from "eventsource-parser";

import { apiError, getAccessToken } from "./auth-token";

function encodeWav(chunks: readonly Float32Array[], sampleRate: number): Blob {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks)
    for (const value of chunk) {
      const sample = Math.max(-1, Math.min(1, value));
      view.setInt16(offset, sample * (sample < 0 ? 32768 : 32767), true);
      offset += 2;
    }
  return new Blob([bytes], { type: "audio/wav" });
}

export type Recording = { stop: () => Promise<File>; cancel: () => void };

/**
 * Records microphone PCM as WAV. Reports level, and calls onSilence after the
 * user has spoken and then stayed quiet for ~1.4s (hands-free stop).
 */
export async function startRecording(opts: { onLevel?: (level: number) => void; onSilence?: () => void; maxMs?: number }): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const context = new AudioContext();
  await context.resume();
  const source = context.createMediaStreamSource(stream);
  const node = context.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let spoke = false;
  let quietSince = 0;
  let silenceFired = false;
  const startedAt = performance.now();
  node.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));
    let sum = 0;
    for (let i = 0; i < input.length; i++) {
      const v = input[i] ?? 0;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / input.length);
    opts.onLevel?.(Math.min(1, rms * 9));
    const now = performance.now();
    if (rms > 0.035) {
      spoke = true;
      quietSince = 0;
    } else if (spoke) {
      quietSince ||= now;
      if (!silenceFired && now - quietSince > 1400) {
        silenceFired = true;
        opts.onSilence?.();
      }
    }
    if (!silenceFired && now - startedAt > (opts.maxMs ?? 60_000)) {
      silenceFired = true;
      opts.onSilence?.();
    }
  };
  source.connect(node);
  node.connect(context.destination);
  let done = false;
  const release = () => {
    done = true;
    stream.getTracks().forEach((t) => t.stop());
    node.disconnect();
    source.disconnect();
    node.onaudioprocess = null;
    opts.onLevel?.(0);
  };
  return {
    async stop() {
      if (done) throw new Error("Rekaman sudah berhenti");
      release();
      const blob = encodeWav(chunks, context.sampleRate);
      await context.close().catch(() => undefined);
      if (blob.size < 8000 || !spoke) throw new Error("Aku nggak dengar suaramu. Coba bicara lebih dekat ke mic ya.");
      return new File([blob], "rekaman.wav", { type: "audio/wav" });
    },
    cancel() {
      if (done) return;
      release();
      void context.close().catch(() => undefined);
    },
  };
}

export async function transcribe(file: File, onDelta?: (text: string) => void): Promise<string> {
  const token = await getAccessToken();
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!response.ok || !response.body) throw await apiError(response, "Gagal mengenali suara.");
  let text = "";
  let final: string | null = null;
  let failure: string | null = null;
  const parser = createParser({
    onEvent(event) {
      try {
        const payload = JSON.parse(event.data) as { type?: string; delta?: string; text?: string; error?: { message?: string } };
        if (payload.type === "transcript.text.delta" && payload.delta) {
          text += payload.delta;
          onDelta?.(text);
        } else if (payload.type === "transcript.text.done") {
          final = payload.text ?? text;
        } else if (payload.type === "error" || payload.error) {
          failure = payload.error?.message ?? "Gagal mengenali suara.";
        }
      } catch {
        /* ignore keep-alives */
      }
    },
  });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    parser.feed(next.value);
  }
  if (failure) throw new Error(failure);
  const result = (final ?? text).trim();
  if (!result) throw new Error("Aku nggak menangkap kata-katanya. Coba ulangi ya.");
  return result;
}
