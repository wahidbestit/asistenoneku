import { createOpenAI } from "@ai-sdk/openai";
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from "ai";
import { z } from "zod";

import { buildChatInstructions } from "@/lib/assistant-options";
import { chatModelOption, videoModelOption } from "@/lib/model-options";
import { CREDIT_COSTS, QUOTA_MESSAGE } from "@/lib/usage";
import type { Json } from "@/integrations/supabase/types";

import { authenticateRequest, loadPersona, unauthorized, type AuthedContext } from "./auth.server";
import { CHAT_MODEL, GATEWAY_URL, getLovableKey } from "./config.server";
import { generateImageToStorage, searchWebImages, searchYouTube, signOwnPaths, startVideoJob } from "./media.server";
import { consumeCredits, refundCredits } from "./usage.server";
import { createLovableAiGatewayRunIdFetch, getLovableAiGatewayRunId, withLovableAiGatewayRunIdHeader } from "./run-id";

const MEDIA_PREFIX = "media:";
const IMAGE_HISTORY_WINDOW = 6;

/**
 * History sent to the model: text plus the user's recent uploaded images (as short-lived signed URLs).
 * Uploaded videos are represented by their extracted frames. Reasoning/tool items are not replayed.
 */
async function modelHistory(messages: UIMessage[], ctx: AuthedContext): Promise<UIMessage[]> {
  const recent = messages.slice(-30);
  const paths: string[] = [];
  recent.forEach((m, i) => {
    if (m.role !== "user" || i < recent.length - IMAGE_HISTORY_WINDOW) return;
    for (const p of m.parts) if (p.type === "file" && p.mediaType.startsWith("image/") && p.url.startsWith(MEDIA_PREFIX)) paths.push(p.url.slice(MEDIA_PREFIX.length));
  });
  const urls = ctx.userId === "guest-user-local" ? new Map<string, string>() : await signOwnPaths(ctx, paths);
  return recent
    .map((m) => {
      const parts: UIMessage["parts"] = [];
      for (const p of m.parts) {
        if (p.type === "text") parts.push(p);
        else if (p.type === "file" && m.role === "user") {
          if (p.mediaType.startsWith("video/")) parts.push({ type: "text", text: "[Aku mengirim video. Beberapa cuplikan frame-nya terlampir.]" });
          else if (p.mediaType.startsWith("image/")) {
            const url = urls.get(p.url.slice(MEDIA_PREFIX.length));
            if (url) parts.push({ ...p, url });
            else if (p.filename !== "__frame__") parts.push({ type: "text", text: "[gambar yang dikirim sebelumnya]" });
          }
        } else if (p.type.startsWith("tool-") && "state" in p && p.state === "output-available") {
          const name = p.type.slice(5);
          parts.push({ type: "text", text: `[Kamu sudah menampilkan hasil ${name} kepada pengguna.]` });
        }
      }
      return { ...m, parts };
    })
    .filter((m) => m.parts.length > 0);
}

const MEDIA_INSTRUCTIONS = [
  "Kamu bisa menampilkan gambar dan video langsung di obrolan memakai alat berikut:",
  "- buat_gambar: saat pengguna minta dibuatkan/digambarkan/didesain gambar, ilustrasi, poster, stiker, meme. Tulis prompt gambar yang detail dalam bahasa Inggris.",
  "- cari_gambar: saat pengguna ingin melihat foto nyata (tempat, hewan, tokoh sejarah, benda). Kata kunci boleh bahasa Inggris agar hasilnya lebih banyak.",
  "- cari_video: saat pengguna ingin menonton video, tutorial, musik, lagu, berita video, atau hiburan. Hasilnya video YouTube yang bisa langsung diputar.",
  "- buat_video: HANYA saat pengguna jelas minta dibuatkan video baru. Prosesnya 1-3 menit; beri tahu pengguna untuk menunggu. Tulis prompt dalam bahasa Inggris dan sebut suasana suaranya.",
  "Setelah memakai alat, jangan menulis ulang URL atau ID; cukup beri komentar singkat yang natural tentang hasilnya.",
  "Jika pengguna mengirim gambar atau cuplikan video, lihat dengan teliti lalu jelaskan atau jawab pertanyaannya.",
  "Saat pengguna bosan atau ingin hiburan, tawarkan dengan semangat: tebak-tebakan, pantun, cerita lucu, kuis seru, video lucu dari YouTube, atau gambar kocak buatanmu.",
].join("\n");

/** Parts persisted to the database: drop encrypted reasoning blobs. */
function storableParts(message: UIMessage) {
  return message.parts.filter((p) => p.type !== "reasoning" && p.type !== "step-start") as unknown as Json;
}

export async function handleChat(request: Request) {
  const ctx = await authenticateRequest(request);
  if (!ctx) return unauthorized();

  let body: { threadId?: unknown; messages?: unknown; llmConfig?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Permintaan tidak valid." }, { status: 400 });
  }
  const threadId = typeof body.threadId === "string" ? body.threadId : "";
  const messages = Array.isArray(body.messages) ? (body.messages as UIMessage[]) : [];
  if (!threadId || messages.length === 0) return Response.json({ message: "Permintaan tidak valid." }, { status: 400 });

  const isGuest = ctx.userId === "guest-user-local" || threadId.startsWith("local-");
  let thread: { id: string; title: string } | null = null;
  if (isGuest) {
    thread = { id: threadId, title: "Obrolan Lokal" };
  } else {
    const { data } = await ctx.supabase.from("threads").select("id, title").eq("id", threadId).maybeSingle();
    thread = data;
  }
  if (!thread) return Response.json({ message: "Obrolan tidak ditemukan." }, { status: 404 });

  const persona = await loadPersona(ctx);

  // Parse LLM config (supports UI-provided config, headers, or environment variables)
  const rawConfig = (body.llmConfig && typeof body.llmConfig === "object" ? body.llmConfig : {}) as {
    provider?: string;
    geminiApiKey?: string;
    geminiModel?: string;
    localEndpoint?: string;
    localModel?: string;
  };

  const providerType = rawConfig.provider || request.headers.get("x-llm-provider") || "gateway";
  const isCustomProvider = providerType === "gemini" || providerType === "local";

  let quotaCharged = false;
  let chargedAt: number | undefined;
  if (!isCustomProvider && !isGuest) {
    const quota = await consumeCredits(ctx, "pesan", CREDIT_COSTS.pesan);
    if (!quota.ok) return Response.json({ message: QUOTA_MESSAGE }, { status: 403 });
    quotaCharged = true;
    chargedAt = quota.chargedAt;
  }

  const videoChoice = videoModelOption(persona.videoModel);
  let provider;
  let chatModelId: string;
  let useResponses = false;
  let runIdFetch: ReturnType<typeof createLovableAiGatewayRunIdFetch> | null = null;

  if (providerType === "gemini") {
    const geminiApiKey =
      rawConfig.geminiApiKey ||
      request.headers.get("x-gemini-key") ||
      process.env["GEMINI_API_KEY"];

    if (!geminiApiKey) {
      return Response.json(
        { message: "Gemini API Key belum dimasukkan. Silakan atur di menu Pengaturan AI (Studio Wajah) atau isi GEMINI_API_KEY di file .env." },
        { status: 400 },
      );
    }

    chatModelId =
      rawConfig.geminiModel ||
      request.headers.get("x-gemini-model") ||
      process.env["GEMINI_MODEL"] ||
      "gemini-2.5-flash";

    provider = createOpenAI({
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: geminiApiKey,
    });
    useResponses = false;
  } else if (providerType === "local") {
    const rawEndpoint =
      rawConfig.localEndpoint ||
      request.headers.get("x-local-endpoint") ||
      process.env["LOCAL_LLM_URL"] ||
      "http://127.0.0.1:11434/v1";

    const cleanEndpoint = rawEndpoint.replace(/\/+$/, "");
    chatModelId =
      rawConfig.localModel ||
      request.headers.get("x-local-model") ||
      process.env["LOCAL_LLM_MODEL"] ||
      "llama3.2";

    provider = createOpenAI({
      baseURL: cleanEndpoint,
      apiKey: "local-llm",
    });
    useResponses = false;
  } else {
    // Default: Lovable AI Gateway
    const chatChoice = chatModelOption(persona.chatModel);
    chatModelId = chatChoice.id === "auto" ? CHAT_MODEL : chatChoice.id;
    useResponses = chatChoice.api === "responses";
    const apiKey = getLovableKey();
    runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
    provider = createOpenAI({
      baseURL: `${GATEWAY_URL}/v1`,
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
      fetch: runIdFetch.fetch,
    });
  }

  const recent = await modelHistory(messages, ctx);
  const result = streamText({
    model: useResponses ? provider.responses(chatModelId) : provider.chat(chatModelId),
    instructions: `${buildChatInstructions(persona)}\n\n${MEDIA_INSTRUCTIONS}`,
    messages: await convertToModelMessages(recent),
    abortSignal: request.signal,
    stopWhen: stepCountIs(8),
    tools: {
      ...(useResponses ? { web_search: provider.tools.webSearch({}) } : {}),
      buat_gambar: tool({
        description: "Membuat gambar baru dengan AI lalu menampilkannya di obrolan.",
        inputSchema: z.object({ prompt: z.string().describe("Deskripsi gambar yang detail, dalam bahasa Inggris") }),
        execute: async ({ prompt }) => {
          const charge = await consumeCredits(ctx, "gambar", CREDIT_COSTS.gambar);
          if (!charge.ok) throw new Error(QUOTA_MESSAGE);
          try {
            return { path: await generateImageToStorage(ctx, prompt), prompt };
          } catch (error) {
            await refundCredits(ctx, "gambar", CREDIT_COSTS.gambar, charge.chargedAt);
            throw error;
          }
        },
      }),
      cari_gambar: tool({
        description: "Mencari foto nyata berlisensi bebas dari internet (Wikimedia Commons) untuk ditampilkan.",
        inputSchema: z.object({ query: z.string().describe("Kata kunci pencarian foto") }),
        execute: async ({ query }) => ({ query, images: await searchWebImages(query) }),
      }),
      cari_video: tool({
        description: "Mencari video YouTube yang bisa langsung diputar di obrolan.",
        inputSchema: z.object({ query: z.string().describe("Kata kunci pencarian video") }),
        execute: async ({ query }) => ({ query, videos: await searchYouTube(query) }),
      }),
      buat_video: tool({
        description: "Membuat klip video AI baru berdurasi ~6 detik dengan suara. Proses 1-3 menit.",
        inputSchema: z.object({ prompt: z.string().describe("Deskripsi adegan, kamera, suasana, dan suara, dalam bahasa Inggris") }),
        execute: async ({ prompt }) => {
          const charge = await consumeCredits(ctx, "video", videoChoice.credits);
          if (!charge.ok) throw new Error(QUOTA_MESSAGE);
          const model = videoChoice.id === "auto" ? undefined : videoChoice.id;
          try {
            return { jobId: await startVideoJob(ctx, prompt, model), prompt };
          } catch (error) {
            await refundCredits(ctx, "video", videoChoice.credits, charge.chargedAt);
            throw error;
          }
        },
      }),
    },
    providerOptions: useResponses
      ? {
          openai: {
            forceReasoning: true,
            reasoningEffort: "low",
            reasoningSummary: "auto",
            store: false,
            include: ["reasoning.encrypted_content"],
          },
        }
      : {},
  });

  let streamFailed = false;
  const response = result.toUIMessageStreamResponse({
    originalMessages: messages,
    generateMessageId: () => crypto.randomUUID(),
    sendReasoning: true,
    onError: (error) => {
      streamFailed = true;
      const status = (error as { statusCode?: number } | null)?.statusCode;
      if (status === 402) return "Kredit AI di aplikasi ini sedang habis. Pemilik aplikasi perlu menambah kredit dulu.";
      if (status === 429) return "Terlalu banyak permintaan (Rate limit). Tunggu sebentar lalu coba lagi.";
      if (status === 403) return "Akses ditolak atau API key tidak valid. Silakan periksa kembali di Pengaturan AI.";
      console.error("Chat stream failed", error);
      const errMsg = (error as Error)?.message || "";
      if (errMsg.includes("fetch failed") || errMsg.includes("ECONNREFUSED")) {
        return "Gagal terhubung ke LLM Lokal. Pastikan Ollama atau LM Studio sudah berjalan di PC ini.";
      }
      if (errMsg.includes("API_KEY_INVALID") || errMsg.includes("API key not valid")) {
        return "Gemini API Key tidak valid. Silakan cek kembali di Pengaturan AI.";
      }
      return errMsg || "Gagal mendapatkan jawaban. Coba lagi ya.";
    },
    onEnd: async ({ messages: finalMessages }) => {
      if (isGuest) return;
      if (streamFailed && quotaCharged && chargedAt) {
        const known = new Set(messages.map((m) => m.id));
        const reply = finalMessages.find((m) => m.role === "assistant" && !known.has(m.id));
        const answered = reply?.parts.some((p) => (p.type === "text" && p.text.trim()) || p.type.startsWith("tool-"));
        if (!answered) await refundCredits(ctx, "pesan", CREDIT_COSTS.pesan, chargedAt);
      }
      try {
        const { data: existing, error: readError } = await ctx.supabase
          .from("messages")
          .select("message_id")
          .eq("thread_id", threadId);
        if (readError) throw readError;
        const known = new Set((existing ?? []).map((r) => r.message_id));
        const rows = finalMessages
          .filter((m) => !known.has(m.id) && (m.role === "user" || m.role === "assistant"))
          .map((m) => ({
            thread_id: threadId,
            user_id: ctx.userId,
            message_id: m.id,
            role: m.role,
            parts: storableParts(m),
          }));
        if (rows.length) {
          const { error } = await ctx.supabase.from("messages").insert(rows);
          if (error) throw error;
        }
        const update: { updated_at: string; title?: string } = { updated_at: new Date().toISOString() };
        if (thread.title === "Obrolan baru") {
          const firstUser = finalMessages.find((m) => m.role === "user");
          const text = firstUser?.parts.find((p) => p.type === "text");
          if (!text && firstUser) update.title = "Kiriman media";
          if (text && text.type === "text") update.title = text.text.replace(/\s+/g, " ").trim().slice(0, 48) || thread.title;
        }
        const { error: updateError } = await ctx.supabase.from("threads").update(update).eq("id", threadId);
        if (updateError) throw updateError;
      } catch (error) {
        console.error("Failed to persist chat messages", error);
      }
    },
  });
  return runIdFetch ? withLovableAiGatewayRunIdHeader(response, runIdFetch) : response;
}
