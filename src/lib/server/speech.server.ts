import { VOICE_IDS } from "@/lib/assistant-options";

import { authenticateRequest, unauthorized } from "./auth.server";
import { GATEWAY_URL, getLovableKey, STT_MODEL, TTS_MODEL } from "./config.server";

const MAX_TTS_CHARS = 1200;
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

export async function handleSpeech(request: Request) {
  const ctx = await authenticateRequest(request);
  if (!ctx) return unauthorized();
  let body: { text?: unknown; voice?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Permintaan tidak valid." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_TTS_CHARS) : "";
  const voice = typeof body.voice === "string" && VOICE_IDS.includes(body.voice) ? body.voice : "Kore";
  if (!text) return Response.json({ message: "Teks kosong." }, { status: 400 });

  try {
    const upstream = await fetch(`${GATEWAY_URL}/v1/audio/speech`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getLovableKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: TTS_MODEL,
        contents: [{ role: "user", parts: [{ text: `Say in a warm, natural, conversational Indonesian voice: ${text}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
        stream_format: "sse",
      }),
      signal: request.signal,
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "text/event-stream",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return new Response(null, { status: 499 });
    throw error;
  }
}

export async function handleTranscribe(request: Request) {
  const ctx = await authenticateRequest(request);
  if (!ctx) return unauthorized();
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_AUDIO_BYTES) return Response.json({ message: "Rekaman terlalu panjang." }, { status: 413 });

  let file: File | null = null;
  try {
    const form = await request.formData();
    const value = form.get("file");
    file = value instanceof File ? value : null;
  } catch {
    return Response.json({ message: "Rekaman tidak valid." }, { status: 400 });
  }
  if (!file || !file.size || file.size > MAX_AUDIO_BYTES || !file.type.startsWith("audio/")) {
    return Response.json({ message: "Rekaman tidak valid." }, { status: 400 });
  }

  const form = new FormData();
  form.append("model", STT_MODEL);
  form.append("file", file, file.name || "rekaman.wav");
  form.append("response_format", "json");
  form.append("stream", "true");
  form.append("prompt", "Percakapan santai dalam Bahasa Indonesia dengan asisten AI.");
  try {
    const upstream = await fetch(`${GATEWAY_URL}/v1/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getLovableKey()}` },
      body: form,
      signal: request.signal,
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "text/event-stream",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return new Response(null, { status: 499 });
    throw error;
  }
}
