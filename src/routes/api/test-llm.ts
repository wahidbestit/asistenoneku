import { createFileRoute } from "@tanstack/react-router";

import { authenticateRequest, unauthorized } from "@/lib/server/auth.server";

export const Route = createFileRoute("/api/test-llm")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ctx = await authenticateRequest(request);
        if (!ctx) return unauthorized();

        let body: {
          provider?: string;
          geminiApiKey?: string;
          geminiModel?: string;
          localEndpoint?: string;
          localModel?: string;
        } = {};
        try {
          body = await request.json();
        } catch {
          return Response.json({ ok: false, message: "Format permintaan tidak valid." }, { status: 400 });
        }

        const provider = body.provider ?? "gateway";

        if (provider === "gemini") {
          const key = body.geminiApiKey || process.env["GEMINI_API_KEY"];
          if (!key) {
            return Response.json(
              { ok: false, message: "Gemini API Key belum diisi. Masukkan API Key terlebih dahulu." },
              { status: 400 },
            );
          }
          const model = body.geminiModel || process.env["GEMINI_MODEL"] || "gemini-2.5-flash";

          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 8000);
            const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${key}`,
              },
              body: JSON.stringify({
                model,
                messages: [{ role: "user", content: "Ping" }],
                max_tokens: 5,
              }),
              signal: ctrl.signal,
            });
            clearTimeout(timer);

            if (!res.ok) {
              const errBody = await res.text();
              let errMsg = errBody;
              try {
                const parsed = JSON.parse(errBody);
                errMsg = parsed?.error?.message ?? errBody;
              } catch {
                /* ignore */
              }
              return Response.json({
                ok: false,
                message: `Google Gemini menolak permintaan (${res.status}): ${errMsg.slice(0, 200)}`,
              });
            }

            return Response.json({
              ok: true,
              message: `Koneksi Google Gemini API (${model}) aktif dan berfungsi dengan baik! ✨`,
            });
          } catch (e) {
            return Response.json({
              ok: false,
              message: e instanceof Error ? `Gagal menghubungi Gemini API: ${e.message}` : "Gagal menghubungi Gemini API.",
            });
          }
        }

        if (provider === "local") {
          const rawEndpoint = body.localEndpoint || process.env["LOCAL_LLM_URL"] || "http://127.0.0.1:11434/v1";
          const cleanEndpoint = rawEndpoint.replace(/\/+$/, "");
          const model = body.localModel || process.env["LOCAL_LLM_MODEL"] || "llama3.2";

          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 5000);
            const res = await fetch(`${cleanEndpoint}/models`, {
              headers: { Authorization: "Bearer local-llm" },
              signal: ctrl.signal,
            });
            clearTimeout(timer);

            if (!res.ok) {
              return Response.json({
                ok: false,
                message: `Server LLM Lokal merespon dengan status ${res.status}. Pastikan endpoint URL benar.`,
              });
            }

            const data = (await res.json()) as { data?: { id?: string }[] };
            const modelNames = Array.isArray(data?.data)
              ? data.data.map((m) => m.id).filter((id): id is string => typeof id === "string")
              : [];

            const isModelFound = modelNames.length === 0 || modelNames.some((m) => m.toLowerCase().includes(model.toLowerCase()));

            return Response.json({
              ok: true,
              message: isModelFound
                ? `LLM Lokal terhubung! Model "${model}" siap digunakan.`
                : `LLM Lokal terhubung! (Model terdeteksi: ${modelNames.slice(0, 3).join(", ") || "tidak ada"})`,
              models: modelNames,
            });
          } catch {
            return Response.json({
              ok: false,
              message: `Tidak dapat terhubung ke ${cleanEndpoint}. Pastikan Ollama atau LM Studio sudah dijalankan di PC ini.`,
            });
          }
        }

        return Response.json({
          ok: true,
          message: "Mode Cloud Lovable Gateway aktif (default).",
        });
      },
    },
  },
});
