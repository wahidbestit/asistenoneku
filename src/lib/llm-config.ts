export type LLMProvider = "gateway" | "gemini" | "local";

export type LLMConfig = {
  provider: LLMProvider;
  geminiApiKey: string;
  geminiModel: string;
  localEndpoint: string;
  localModel: string;
};

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  provider: "gateway",
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  localEndpoint: "http://localhost:11434/v1",
  localModel: "llama3.2",
};

export const GEMINI_MODELS = [
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", desc: "Sangat cepat, cerdas, & efisien (Rekomendasi Google)" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", desc: "Generasi baru Google, respon secepat kilat" },
  { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash", desc: "Model stabil & ringan untuk percakapan" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", desc: "Model tercanggih untuk penalaran mendalam & coding" },
] as const;

export const LOCAL_PRESETS = [
  { label: "Ollama (Default)", endpoint: "http://localhost:11434/v1", defaultModel: "llama3.2" },
  { label: "LM Studio", endpoint: "http://localhost:1234/v1", defaultModel: "local-model" },
  { label: "Custom OpenAI API", endpoint: "http://localhost:8000/v1", defaultModel: "default" },
] as const;

const STORAGE_KEY = "asistenone_llm_config";
const CONFIG_CHANGE_EVENT = "asistenone_llm_config_changed";

export function loadLLMConfig(): LLMConfig {
  if (typeof window === "undefined") return DEFAULT_LLM_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      provider: parsed.provider ?? DEFAULT_LLM_CONFIG.provider,
      geminiApiKey: parsed.geminiApiKey ?? "",
      geminiModel: parsed.geminiModel || DEFAULT_LLM_CONFIG.geminiModel,
      localEndpoint: parsed.localEndpoint || DEFAULT_LLM_CONFIG.localEndpoint,
      localModel: parsed.localModel || DEFAULT_LLM_CONFIG.localModel,
    };
  } catch {
    return DEFAULT_LLM_CONFIG;
  }
}

export function saveLLMConfig(config: LLMConfig) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent(CONFIG_CHANGE_EVENT, { detail: config }));
  } catch (e) {
    console.error("Failed to save LLM config", e);
  }
}

export function subscribeLLMConfig(callback: (config: LLMConfig) => void) {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<LLMConfig>;
    if (custom.detail) callback(custom.detail);
    else callback(loadLLMConfig());
  };
  window.addEventListener(CONFIG_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CONFIG_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
