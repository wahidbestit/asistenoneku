import { supabase } from "@/integrations/supabase/client";
import { isGuestMode } from "@/lib/auth-local";

export async function getAccessToken(): Promise<string> {
  if (isGuestMode()) {
    return "guest-local-token";
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sesi berakhir. Silakan masuk lagi.");
  return token;
}

export async function apiError(response: Response, fallback: string) {
  let message = fallback;
  try {
    const body = (await response.json()) as { message?: string; error?: { message?: string } };
    message = body.message ?? body.error?.message ?? fallback;
  } catch {
    /* keep fallback */
  }
  if (response.status === 402) message = "Kredit AI habis. Tambahkan kredit untuk melanjutkan.";
  if (response.status === 429) message = "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.";
  return new Error(message);
}
