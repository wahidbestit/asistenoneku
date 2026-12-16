import { Check, CheckCircle2, Cpu, ExternalLink, Eye, EyeOff, Globe2, Loader2, Server, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAccessToken } from "@/lib/auth-token";
import {
  GEMINI_MODELS,
  LOCAL_PRESETS,
  type LLMConfig,
  type LLMProvider,
} from "@/lib/llm-config";
import { cn } from "@/lib/utils";

type Props = {
  config: LLMConfig;
  onChange: (patch: Partial<LLMConfig>) => void;
};

export function LLMConfigPanel({ config, onChange }: Props) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function handleTest(targetProvider: LLMProvider = config.provider) {
    setTesting(true);
    setTestResult(null);
    try {
      const token = await getAccessToken();
      const res = await fetch("/api/test-llm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider: targetProvider,
          geminiApiKey: config.geminiApiKey,
          geminiModel: config.geminiModel,
          localEndpoint: config.localEndpoint,
          localModel: config.localModel,
        }),
      });
      const data = (await res.json()) as { ok: boolean; message: string };
      setTestResult(data);
      if (data.ok) {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal menguji koneksi";
      setTestResult({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Label className="text-sm font-semibold">Penyedia Model AI (LLM)</Label>
        <p className="text-xs text-muted-foreground mt-0.5">
          Pilih mesin AI yang ingin digunakan untuk memproses obrolan.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {/* Lovable Cloud */}
          <button
            type="button"
            onClick={() => {
              onChange({ provider: "gateway" });
              setTestResult(null);
            }}
            className={cn(
              "flex flex-col items-start rounded-xl border p-3 text-left transition hover:border-primary/40",
              config.provider === "gateway" ? "border-primary bg-primary/10 shadow-glow" : "border-border bg-background/50",
            )}
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="size-3.5" /> Lovable Cloud
              </span>
              {config.provider === "gateway" && <Check className="size-3.5 text-primary" />}
            </div>
            <span className="mt-1 text-xs text-muted-foreground">Default · Kuota harian</span>
          </button>

          {/* Google Gemini API */}
          <button
            type="button"
            onClick={() => {
              onChange({ provider: "gemini" });
              setTestResult(null);
            }}
            className={cn(
              "flex flex-col items-start rounded-xl border p-3 text-left transition hover:border-primary/40",
              config.provider === "gemini" ? "border-primary bg-primary/10 shadow-glow" : "border-border bg-background/50",
            )}
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-500">
                <Globe2 className="size-3.5" /> Gemini API
              </span>
              {config.provider === "gemini" && <Check className="size-3.5 text-primary" />}
            </div>
            <span className="mt-1 text-xs text-muted-foreground">API Key pribadi · Kuota mandiri</span>
          </button>

          {/* Local LLM */}
          <button
            type="button"
            onClick={() => {
              onChange({ provider: "local" });
              setTestResult(null);
            }}
            className={cn(
              "flex flex-col items-start rounded-xl border p-3 text-left transition hover:border-primary/40",
              config.provider === "local" ? "border-primary bg-primary/10 shadow-glow" : "border-border bg-background/50",
            )}
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
                <Cpu className="size-3.5" /> LLM Lokal (PC)
              </span>
              {config.provider === "local" && <Check className="size-3.5 text-primary" />}
            </div>
            <span className="mt-1 text-xs text-muted-foreground">Ollama / LM Studio · Offline & Gratis</span>
          </button>
        </div>
      </div>

      {/* Detail Konfigurasi Gemini API */}
      {config.provider === "gemini" && (
        <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 space-y-4 animate-rise">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
              <Globe2 className="size-4" /> Pengaturan Google Gemini API
            </span>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-primary hover:underline flex items-center gap-1"
            >
              Dapatkan API Key Gratis <ExternalLink className="size-3" />
            </a>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="gemini-key" className="text-xs">
              Gemini API Key
            </Label>
            <div className="relative">
              <Input
                id="gemini-key"
                type={showKey ? "text" : "password"}
                placeholder="AIzaSy..."
                value={config.geminiApiKey}
                onChange={(e) => {
                  onChange({ geminiApiKey: e.target.value.trim() });
                  setTestResult(null);
                }}
                className="h-10 pr-10 rounded-xl font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? "Sembunyikan API key" : "Tampilkan API key"}
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              API key disimpan aman di browser Anda (atau bisa diisi di file <code>.env</code> sebagai <code>GEMINI_API_KEY</code>).
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label className="text-xs">Model Gemini</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {GEMINI_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ geminiModel: m.id })}
                  className={cn(
                    "rounded-xl border p-2.5 text-left transition",
                    config.geminiModel === m.id
                      ? "border-blue-500 bg-blue-500/10 font-medium"
                      : "border-border bg-background/60 hover:border-blue-500/30",
                  )}
                >
                  <span className="block text-xs font-semibold">{m.label}</span>
                  <span className="block text-[11px] text-muted-foreground">{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1 flex items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testing || !config.geminiApiKey}
              onClick={() => void handleTest("gemini")}
              className="rounded-xl gap-1.5 text-xs"
            >
              {testing ? <Loader2 className="size-3.5 animate-spin" /> : <Server className="size-3.5" />}
              Tes Koneksi Gemini
            </Button>
          </div>
        </div>
      )}

      {/* Detail Konfigurasi Local LLM */}
      {config.provider === "local" && (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-4 animate-rise">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Cpu className="size-4" /> Pengaturan LLM Lokal di PC Ini
            </span>
            <span className="text-[11px] text-muted-foreground">100% Offline & Tanpa Kuota</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Preset cepat:</span>
            {LOCAL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange({ localEndpoint: p.endpoint, localModel: p.defaultModel })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs transition",
                  config.localEndpoint === p.endpoint
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium"
                    : "border-border bg-background/60 hover:border-emerald-500/40",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="local-endpoint" className="text-xs">
              URL Endpoint API (OpenAI-compatible)
            </Label>
            <Input
              id="local-endpoint"
              type="text"
              placeholder="http://localhost:11434/v1"
              value={config.localEndpoint}
              onChange={(e) => {
                onChange({ localEndpoint: e.target.value.trim() });
                setTestResult(null);
              }}
              className="h-10 rounded-xl font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Untuk <strong>Ollama</strong>: <code>http://localhost:11434/v1</code> · Untuk <strong>LM Studio</strong>: <code>http://localhost:1234/v1</code>
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="local-model" className="text-xs">
              Nama Model
            </Label>
            <Input
              id="local-model"
              type="text"
              placeholder="llama3.2"
              value={config.localModel}
              onChange={(e) => {
                onChange({ localModel: e.target.value.trim() });
                setTestResult(null);
              }}
              className="h-10 rounded-xl font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Contoh model Ollama: <code>llama3.2</code>, <code>qwen2.5</code>, <code>mistral</code>, <code>deepseek-r1</code>.
            </p>
          </div>

          <div className="pt-1 flex items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testing || !config.localEndpoint}
              onClick={() => void handleTest("local")}
              className="rounded-xl gap-1.5 text-xs"
            >
              {testing ? <Loader2 className="size-3.5 animate-spin" /> : <Server className="size-3.5" />}
              Tes Koneksi LLM Lokal
            </Button>
          </div>
        </div>
      )}

      {/* Hasil Tes Koneksi */}
      {testResult && (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-xs animate-rise",
            testResult.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          {testResult.ok ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-500 mt-0.5" />
          ) : (
            <XCircle className="size-4 shrink-0 text-destructive mt-0.5" />
          )}
          <span className="leading-relaxed">{testResult.message}</span>
        </div>
      )}
    </div>
  );
}
