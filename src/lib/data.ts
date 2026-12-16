import { queryOptions } from "@tanstack/react-query";
import type { UIMessage } from "ai";

import { supabase } from "@/integrations/supabase/client";
import { isGuestMode } from "@/lib/auth-local";
import { summarizeUsage, wibDayStart, type UsageSummary } from "@/lib/usage";

export type AssistantSettings = {
  assistant_name: string;
  avatar_type: "character" | "photo";
  character_id: string;
  photo_path: string | null;
  voice: string;
  personality: string;
  auto_speak: boolean;
  chat_model: string;
  video_model: string;
};

export const DEFAULT_SETTINGS: AssistantSettings = {
  assistant_name: "Asisten One",
  avatar_type: "character",
  character_id: "robo",
  photo_path: null,
  voice: "Kore",
  personality: "ramah",
  auto_speak: true,
  chat_model: "auto",
  video_model: "auto",
};

async function currentUserId() {
  if (isGuestMode()) return "guest-user-local";
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Belum masuk");
  return data.user.id;
}

export const settingsQuery = queryOptions({
  queryKey: ["assistant-settings"],
  queryFn: async (): Promise<AssistantSettings> => {
    if (isGuestMode()) {
      if (typeof window !== "undefined") {
        try {
          const saved = localStorage.getItem("asistenone_guest_settings");
          if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        } catch {}
      }
      return DEFAULT_SETTINGS;
    }
    const userId = await currentUserId();
    const { data, error } = await supabase
      .from("assistant_settings")
      .select("assistant_name, avatar_type, character_id, photo_path, voice, personality, auto_speak, chat_model, video_model")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...data, avatar_type: data.avatar_type === "photo" ? "photo" : "character" };
  },
});

export async function saveSettings(settings: AssistantSettings) {
  if (isGuestMode()) {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("asistenone_guest_settings", JSON.stringify(settings));
      } catch {}
    }
    return;
  }
  const userId = await currentUserId();
  const { error } = await supabase
    .from("assistant_settings")
    .upsert({ user_id: userId, ...settings, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export const photoUrlQuery = (path: string | null) =>
  queryOptions({
    queryKey: ["avatar-photo", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (!path) return null;
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });

/** Resize to a square-ish JPEG (max 640px) before upload. */
async function resizeImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = Math.min(bitmap.width, bitmap.height);
  const target = Math.min(640, size);
  const canvas = document.createElement("canvas");
  canvas.width = target;
  canvas.height = target;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar");
  const sx = (bitmap.width - size) / 2;
  const sy = Math.max(0, (bitmap.height - size) / 2 - size * 0.08);
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, target, target);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Gagal memproses gambar"))), "image/jpeg", 0.88),
  );
}

export async function uploadAvatarPhoto(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("File harus berupa gambar");
  const userId = await currentUserId();
  const blob = await resizeImage(file);
  const path = `${userId}/wajah-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
  return path;
}

export type ThreadRow = { id: string; title: string; updated_at: string };

export const threadsQuery = queryOptions({
  queryKey: ["threads"],
  queryFn: async (): Promise<ThreadRow[]> => {
    if (isGuestMode()) {
      if (typeof window !== "undefined") {
        try {
          const saved = localStorage.getItem("asistenone_guest_threads");
          if (saved) return JSON.parse(saved);
          const initial = [{ id: "local-main-thread", title: "Obrolan Utama", updated_at: new Date().toISOString() }];
          localStorage.setItem("asistenone_guest_threads", JSON.stringify(initial));
          return initial;
        } catch {}
      }
      return [{ id: "local-main-thread", title: "Obrolan Utama", updated_at: new Date().toISOString() }];
    }
    const { data, error } = await supabase
      .from("threads")
      .select("id, title, updated_at")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data ?? [];
  },
});

export async function createThread() {
  if (isGuestMode()) {
    const id = `local-thread-${Date.now()}`;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("asistenone_guest_threads");
        const list = saved ? JSON.parse(saved) : [];
        list.unshift({ id, title: "Obrolan baru", updated_at: new Date().toISOString() });
        localStorage.setItem("asistenone_guest_threads", JSON.stringify(list));
      } catch {}
    }
    return id;
  }
  const userId = await currentUserId();
  const { data, error } = await supabase.from("threads").insert({ user_id: userId }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function deleteThread(id: string) {
  if (isGuestMode()) {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("asistenone_guest_threads");
        if (saved) {
          const list = (JSON.parse(saved) as ThreadRow[]).filter((t) => t.id !== id);
          localStorage.setItem("asistenone_guest_threads", JSON.stringify(list));
        }
        localStorage.removeItem(`asistenone_guest_msg_${id}`);
      } catch {}
    }
    return;
  }
  const { error } = await supabase.from("threads").delete().eq("id", id);
  if (error) throw error;
}

export const threadMessagesQuery = (threadId: string) =>
  queryOptions({
    queryKey: ["thread-messages", threadId],
    staleTime: Infinity,
    queryFn: async (): Promise<{ exists: boolean; messages: UIMessage[] }> => {
      if (isGuestMode() || threadId.startsWith("local-")) {
        let messages: UIMessage[] = [];
        if (typeof window !== "undefined") {
          try {
            const saved = localStorage.getItem(`asistenone_guest_msg_${threadId}`);
            if (saved) messages = JSON.parse(saved);
          } catch {}
        }
        return { exists: true, messages };
      }
      const { data: thread, error: threadError } = await supabase.from("threads").select("id").eq("id", threadId).maybeSingle();
      if (threadError) throw threadError;
      if (!thread) return { exists: false, messages: [] };
      const { data, error } = await supabase
        .from("messages")
        .select("message_id, role, parts")
        .eq("thread_id", threadId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return {
        exists: true,
        messages: (data ?? []).map((row) => ({
          id: row.message_id,
          role: row.role === "user" ? "user" : "assistant",
          parts: (Array.isArray(row.parts) ? row.parts : []) as UIMessage["parts"],
        })),
      };
    },
  });

/** Persist live-call captions as plain messages in the thread. */
export async function saveLiveTranscript(threadId: string, rows: { role: "user" | "assistant"; text: string }[]) {
  if (isGuestMode() || threadId.startsWith("local-")) {
    return rows.map((r, i) => ({ id: `live-${Date.now()}-${i}`, role: r.role, parts: [{ type: "text" as const, text: rows[i]?.text ?? "" }] }));
  }
  const userId = await currentUserId();
  const now = Date.now();
  const inserts = rows.map((r, i) => ({
    thread_id: threadId,
    user_id: userId,
    message_id: `live-${crypto.randomUUID()}`,
    role: r.role,
    parts: [{ type: "text", text: r.text }],
    created_at: new Date(now + i).toISOString(),
  }));
  const { error } = await supabase.from("messages").insert(inserts);
  if (error) throw error;
  await supabase.from("threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
  return inserts.map((r, i) => ({ id: r.message_id, role: r.role, parts: [{ type: "text" as const, text: rows[i]?.text ?? "" }] }));
}

/** Today's quota usage for the signed-in user; null when signed out. */
export const usageQuery = queryOptions({
  queryKey: ["usage-today"],
  refetchInterval: 20_000,
  queryFn: async (): Promise<UsageSummary | null> => {
    if (isGuestMode()) {
      return {
        used: 0,
        remaining: 999999,
        limit: 999999,
        counts: { pesan: 0, gambar: 0, video: 0, telepon: 0 },
      };
    }
    const { data: session } = await supabase.auth.getSession();
    const userId = session.session?.user.id;
    if (!userId) return null;
    const { data, error } = await supabase
      .from("usage_events")
      .select("kind, credits")
      .eq("user_id", userId)
      .gte("created_at", wibDayStart().toISOString());
    if (error) throw error;
    return summarizeUsage(data ?? []);
  },
});
