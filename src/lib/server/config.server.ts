// Server-only gateway constants. LOVABLE_API_KEY is read per request.
export const GATEWAY_URL = "https://ai.gateway.lovable.dev";
export const CHAT_MODEL = "openai/gpt-6-astra";
export const TTS_MODEL = "google/gemini-3.1-flash-tts-preview";
export const STT_MODEL = "openai/gpt-transcribe";
export const LIVE_MODEL = "openai/gpt-live-1";

export function getLovableKey() {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("LOVABLE_API_KEY is not configured");
  return key;
}
export const IMAGE_MODEL = "openai/gpt-image-2.5-sunburst";
export const VIDEO_MODEL = "google/gemini-omni-1.1-flash";
export const MEDIA_BUCKET = "chat-media";
