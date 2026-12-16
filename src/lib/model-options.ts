// Browser-safe list of AI models the user may pick in Studio Wajah.
// "auto" means the app default from src/lib/server/config.server.ts.
export type ChatModelOption = { id: string; label: string; desc: string; api: "responses" | "chat" };

export const CHAT_MODELS: readonly ChatModelOption[] = [
  { id: "auto", label: "Otomatis", desc: "GPT-6 Astra · paling pintar", api: "responses" },
  { id: "openai/gpt-6.1-sol", label: "GPT-6.1 Sol", desc: "OpenAI terbaru · lebih hemat", api: "responses" },
  { id: "openai/gpt-6-luna", label: "GPT-6 Luna", desc: "Super cepat & hemat", api: "responses" },
  { id: "google/gemini-4-argon", label: "Gemini 4 Argon", desc: "Google · tanpa cari web", api: "chat" },
];

export type VideoModelOption = { id: string; label: string; desc: string; credits: number };

export const VIDEO_MODELS: readonly VideoModelOption[] = [
  { id: "auto", label: "Otomatis", desc: "Gemini Omni · ada suara", credits: 20 },
  { id: "google/veo-3.1", label: "Veo 3.1", desc: "Kualitas terbaik · paling mahal", credits: 50 },
  { id: "google/veo-3.1-fast", label: "Veo 3.1 Fast", desc: "Cepat · ada suara", credits: 20 },
  { id: "google/veo-3.1-lite", label: "Veo 3.1 Lite", desc: "Paling hemat · ada suara", credits: 10 },
];

export function chatModelOption(id: string | null | undefined): ChatModelOption {
  return CHAT_MODELS.find((m) => m.id === id) ?? CHAT_MODELS[0]!;
}

export function videoModelOption(id: string | null | undefined): VideoModelOption {
  return VIDEO_MODELS.find((m) => m.id === id) ?? VIDEO_MODELS[0]!;
}
