import { queryOptions } from "@tanstack/react-query";
import type { FileUIPart } from "ai";

import { supabase } from "@/integrations/supabase/client";
import { getAccessToken } from "@/lib/auth-token";

export const MEDIA_BUCKET = "chat-media";
export const MEDIA_PREFIX = "media:";
export const FRAME_NAME = "__frame__";
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const mediaUrlQuery = (path: string | null) =>
  queryOptions({
    queryKey: ["chat-media", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (!path) return null;
      const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });

function canvasBlob(canvas: HTMLCanvasElement, quality = 0.85) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal memproses gambar"))), "image/jpeg", quality),
  );
}

/** Downscale big photos (max 1600px) so they upload fast and stay cheap for the model. */
async function prepareImage(file: File): Promise<{ blob: Blob; type: string }> {
  if (file.type === "image/gif") return { blob: file, type: file.type };
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1.5 * 1024 * 1024) return { blob: file, type: file.type };
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { blob: await canvasBlob(canvas), type: "image/jpeg" };
}

/** Grab a few evenly spaced frames from a video so the assistant can "watch" it. */
async function extractFrames(file: File, count = 4): Promise<Blob[]> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("Video tidak bisa dibaca"));
    });
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const scale = Math.min(1, 640 / Math.max(video.videoWidth || 640, video.videoHeight || 640));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || 640) * scale);
    canvas.height = Math.round((video.videoHeight || 360) * scale);
    const ctx = canvas.getContext("2d");
    const frames: Blob[] = [];
    for (let i = 0; i < count; i++) {
      video.currentTime = (duration * (i + 0.5)) / count;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(await canvasBlob(canvas, 0.8));
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function userId() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sesi berakhir. Silakan masuk lagi.");
  return data.user.id;
}

async function put(path: string, blob: Blob, contentType: string) {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, { contentType, upsert: false });
  if (error) throw new Error("Gagal mengunggah file. Coba lagi ya.");
}

/** Uploads chosen photos/videos to the user's private folder and returns message file parts. */
export async function uploadAttachments(files: File[]): Promise<FileUIPart[]> {
  const uid = await userId();
  const parts: FileUIPart[] = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error(`"${file.name}" lebih dari 50 MB`);
    const id = crypto.randomUUID();
    if (file.type.startsWith("image/")) {
      const { blob, type } = await prepareImage(file);
      const path = `${uid}/uploads/${id}.${type.split("/")[1] ?? "jpg"}`;
      await put(path, blob, type);
      parts.push({ type: "file", mediaType: type, url: MEDIA_PREFIX + path, filename: file.name });
    } else if (file.type.startsWith("video/")) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
      const path = `${uid}/uploads/${id}.${ext}`;
      const frames = await extractFrames(file).catch(() => [] as Blob[]);
      await put(path, file, file.type);
      parts.push({ type: "file", mediaType: file.type, url: MEDIA_PREFIX + path, filename: file.name });
      for (const [i, frame] of frames.entries()) {
        const framePath = `${uid}/uploads/${id}-frame${i}.jpg`;
        await put(framePath, frame, "image/jpeg");
        parts.push({ type: "file", mediaType: "image/jpeg", url: MEDIA_PREFIX + framePath, filename: FRAME_NAME });
      }
    } else {
      throw new Error("Hanya gambar dan video yang bisa dikirim");
    }
  }
  return parts;
}

export type VideoJobStatus = { status: string; progress?: number | undefined; url?: string | undefined; error?: string | undefined };

export async function fetchVideoJob(id: string): Promise<VideoJobStatus> {
  const res = await fetch(`/api/media-job?id=${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${await getAccessToken()}` },
  });
  const body = (await res.json().catch(() => ({}))) as VideoJobStatus & { message?: string };
  if (!res.ok) return { status: "failed", error: body.message ?? "Video tidak ditemukan." };
  return body;
}
