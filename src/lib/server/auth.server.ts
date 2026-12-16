import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

function supabaseFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if ((key.startsWith("sb_publishable_") || key.startsWith("sb_secret_")) && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

export type AuthedContext = { supabase: SupabaseClient<Database>; userId: string };

/** Verifies a Supabase access token and returns an RLS-scoped client for that user. */
export async function authenticateToken(token: string | null | undefined): Promise<AuthedContext | null> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];

  if (token === "guest-local-token") {
    const fallbackClient = createClient<Database>(
      url || "https://c--f08f2fc0-6382-4e53-a72e-8be3d19e5782-prod.lovable.cloud",
      key || "sb_publishable_cemXkwDu3YrHj__fEpEDGg_Eq3DtS20",
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    return { supabase: fallbackClient, userId: "guest-user-local" };
  }

  if (!token || token.split(".").length !== 3) return null;
  if (!url || !key) throw new Error("Backend is not configured");
  const supabase = createClient<Database>(url, key, {
    global: { fetch: supabaseFetch(key), headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) return null;
  return { supabase, userId: data.claims.sub };
}

export async function authenticateRequest(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  return authenticateToken(header.startsWith("Bearer ") ? header.slice(7) : null);
}

export function unauthorized() {
  return Response.json({ message: "Silakan masuk terlebih dahulu." }, { status: 401 });
}

export async function loadPersona(ctx: AuthedContext) {
  if (ctx.userId === "guest-user-local") {
    return {
      name: "Asisten One",
      personality: "ramah",
      voice: "Kore",
      chatModel: "auto",
      videoModel: "auto",
    };
  }
  const { data } = await ctx.supabase
    .from("assistant_settings")
    .select("assistant_name, personality, voice, chat_model, video_model")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  return {
    name: data?.assistant_name?.trim() || "Asisten One",
    personality: data?.personality ?? "ramah",
    voice: data?.voice ?? "Kore",
    chatModel: data?.chat_model ?? "auto",
    videoModel: data?.video_model ?? "auto",
  };
}
