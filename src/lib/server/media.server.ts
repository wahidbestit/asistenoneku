import { EventSourceParserStream } from "eventsource-parser/stream";

import type { AuthedContext } from "./auth.server";
import { GATEWAY_URL, IMAGE_MODEL, MEDIA_BUCKET, VIDEO_MODEL, getLovableKey } from "./config.server";

function gatewayHeaders(json = true): Record<string, string> {
  const key = getLovableKey();
  return {
    Authorization: `Bearer ${key}`,
    "X-Lovable-AIG-SDK": "fetch",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function gatewayError(res: Response, fallback: string) {
  const body = (await res.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
  if (res.status === 402) return new Error("Kredit AI habis. Tambahkan kredit untuk melanjutkan.");
  if (res.status === 429) return new Error("Terlalu banyak permintaan. Coba lagi sebentar lagi.");
  return new Error(body?.message ?? body?.error?.message ?? fallback);
}

function base64ToBytes(b64: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Generates an image (streamed until the body ends), stores it in the user's folder, returns the storage path. */
export async function generateImageToStorage(ctx: AuthedContext, prompt: string) {
  const res = await fetch(`${GATEWAY_URL}/v1/images/generations`, {
    method: "POST",
    headers: gatewayHeaders(),
    body: JSON.stringify({ model: IMAGE_MODEL, prompt, stream: true }),
  });
  if (!res.ok || !res.body) throw await gatewayError(res, "Gambar gagal dibuat.");
  let finalB64: string | null = null;
  let failure: string | null = null;
  const events = res.body.pipeThrough(new TextDecoderStream()).pipeThrough(new EventSourceParserStream());
  for await (const event of events as unknown as AsyncIterable<{ data?: string; event?: string }>) {
    if (!event.data || event.data === "[DONE]") continue;
    let data: { type?: string; b64_json?: string; error?: { message?: string }; message?: string };
    try {
      data = JSON.parse(event.data);
    } catch {
      continue;
    }
    if (data.type === "error" || event.event === "error" || data.error) failure = data.error?.message ?? data.message ?? "Gambar gagal dibuat.";
    else if (data.type?.endsWith(".completed") && data.b64_json) finalB64 = data.b64_json;
  }
  if (failure) throw new Error(failure);
  if (!finalB64) throw new Error("Gambar gagal dibuat. Coba lagi ya.");
  const path = `${ctx.userId}/generated/${crypto.randomUUID()}.png`;
  const { error } = await ctx.supabase.storage.from(MEDIA_BUCKET).upload(path, base64ToBytes(finalB64), { contentType: "image/png" });
  if (error) throw new Error("Gambar gagal disimpan.");
  return path;
}

export type WebImage = { title: string; thumb: string; url: string; page: string };

/** Free-licensed photos from Wikimedia Commons (no API key). */
export async function searchWebImages(query: string): Promise<WebImage[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6",
    gsrlimit: "10",
    prop: "imageinfo",
    iiprop: "url|mime",
    iiurlwidth: "640",
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { "User-Agent": "AsistenOne/1.0 (https://asistenone.lovable.app)" },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    query?: { pages?: Record<string, { index?: number; title: string; imageinfo?: { url: string; thumburl?: string; mime: string; descriptionurl: string }[] }> };
  };
  return Object.values(json.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((p) => p.imageinfo?.[0] && /^image\/(jpeg|png|webp|gif)$/.test(p.imageinfo[0].mime))
    .slice(0, 6)
    .map((p) => {
      const info = p.imageinfo![0]!;
      return {
        title: p.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""),
        thumb: info.thumburl ?? info.url,
        url: info.url,
        page: info.descriptionurl,
      };
    });
}

export type WebVideo = { id: string; title: string };

/** YouTube search results (embedded with youtube-nocookie on the client). */
export async function searchYouTube(query: string): Promise<WebVideo[]> {
  const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=id&gl=ID`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
      "Accept-Language": "id-ID,id;q=0.9",
    },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const re = /"videoRenderer":\{"videoId":"([\w-]{11})".{0,1500}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
  const out: WebVideo[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 4) {
    const id = m[1]!;
    if (seen.has(id)) continue;
    seen.add(id);
    let title = m[2]!;
    try {
      title = JSON.parse(`"${title}"`) as string;
    } catch {
      /* keep raw */
    }
    out.push({ id, title });
  }
  return out;
}

type GatewayVideoJob = { id: string; status: string; progress?: number; error?: { message?: string } };

/** Starts a video job and records it for the user. */
export async function startVideoJob(ctx: AuthedContext, prompt: string, model: string = VIDEO_MODEL) {
  // Veo uses its native instances/parameters shape; Gemini Omni uses input/response_format.
  const body = model.startsWith("google/veo-")
    ? {
        model,
        instances: [{ prompt }],
        parameters: { durationSeconds: 6, resolution: "720p", sampleCount: 1, aspectRatio: "16:9", generateAudio: true },
      }
    : { model, input: prompt, response_format: { type: "video", resolution: "720p", duration: "6s" } };
  const res = await fetch(`${GATEWAY_URL}/v1/videos`, {
    method: "POST",
    headers: gatewayHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await gatewayError(res, "Video gagal dibuat.");
  const job = (await res.json()) as GatewayVideoJob;
  const { data, error } = await ctx.supabase
    .from("media_jobs")
    .insert({ user_id: ctx.userId, gateway_id: job.id, kind: "video", prompt, status: job.status ?? "queued" })
    .select("id")
    .single();
  if (error) throw new Error("Video gagal dicatat.");
  return data.id;
}

export type VideoJobStatus = { status: string; progress?: number | undefined; url?: string | undefined; error?: string | undefined };

async function signed(ctx: AuthedContext, path: string) {
  const { data } = await ctx.supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl;
}

/** Polls a video job; on completion downloads the MP4 into private storage once. */
export async function pollVideoJob(ctx: AuthedContext, id: string): Promise<VideoJobStatus | null> {
  const { data: row } = await ctx.supabase.from("media_jobs").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  if (row.status === "completed" && row.storage_path) return { status: "completed", url: await signed(ctx, row.storage_path) };
  if (row.status === "failed") return { status: "failed", error: row.error ?? "Video gagal dibuat." };

  const res = await fetch(`${GATEWAY_URL}/v1/videos/${encodeURIComponent(row.gateway_id)}`, { headers: gatewayHeaders(false) });
  if (!res.ok) {
    if (res.status === 429 || res.status >= 500) return { status: row.status };
    const err = await gatewayError(res, "Video gagal dibuat.");
    await ctx.supabase.from("media_jobs").update({ status: "failed", error: err.message, updated_at: new Date().toISOString() }).eq("id", id);
    return { status: "failed", error: err.message };
  }
  const job = (await res.json()) as GatewayVideoJob;
  if (job.status === "failed") {
    const message = job.error?.message ?? "Video gagal dibuat.";
    await ctx.supabase.from("media_jobs").update({ status: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", id);
    return { status: "failed", error: message };
  }
  if (job.status !== "completed") {
    if (job.status !== row.status) await ctx.supabase.from("media_jobs").update({ status: job.status, updated_at: new Date().toISOString() }).eq("id", id);
    return { status: job.status, progress: job.progress };
  }
  const content = await fetch(`${GATEWAY_URL}/v1/videos/${encodeURIComponent(row.gateway_id)}/content`, { headers: gatewayHeaders(false) });
  if (!content.ok) return { status: "in_progress", progress: 100 };
  const path = `${ctx.userId}/videos/${id}.mp4`;
  const { error } = await ctx.supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, await content.arrayBuffer(), { contentType: "video/mp4", upsert: true });
  if (error) return { status: "in_progress", progress: 100 };
  await ctx.supabase.from("media_jobs").update({ status: "completed", storage_path: path, updated_at: new Date().toISOString() }).eq("id", id);
  return { status: "completed", url: await signed(ctx, path) };
}

/** Signed URLs for the user's own uploaded media (paths must sit in their folder). */
export async function signOwnPaths(ctx: AuthedContext, paths: string[]) {
  const own = paths.filter((p) => p.startsWith(`${ctx.userId}/`));
  if (!own.length) return new Map<string, string>();
  const { data } = await ctx.supabase.storage.from(MEDIA_BUCKET).createSignedUrls(own, 60 * 60);
  const map = new Map<string, string>();
  for (const item of data ?? []) if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  return map;
}
