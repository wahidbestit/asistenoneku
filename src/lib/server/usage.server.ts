import { DAILY_CREDIT_LIMIT, type UsageKind } from "@/lib/usage";

import type { AuthedContext } from "./auth.server";

/** Atomically charges today's quota for the signed-in user. Returns false when the quota would be exceeded. */
export async function consumeCredits(ctx: AuthedContext, kind: UsageKind, cost: number) {
  const chargedAt = Date.now();
  const { data, error } = await ctx.supabase.rpc("consume_credits", {
    _kind: kind,
    _cost: cost,
    _daily_limit: DAILY_CREDIT_LIMIT,
  });
  if (error) throw new Error("Kuota pemakaian tidak bisa dicek. Coba lagi sebentar.");
  const result = data as { ok?: boolean; used?: number } | null;
  return { ok: result?.ok === true, used: result?.used ?? 0, chargedAt };
}

/**
 * Gives back a charge when the AI action failed before producing anything (e.g. gateway out of credits).
 * Runs server-side only with the admin client, so users can never refund themselves.
 */
export async function refundCredits(ctx: AuthedContext, kind: UsageKind, cost: number, chargedAt: number) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(chargedAt - 60_000).toISOString();
    const { data: row } = await supabaseAdmin
      .from("usage_events")
      .select("id")
      .eq("user_id", ctx.userId)
      .eq("kind", kind)
      .eq("credits", cost)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (row) await supabaseAdmin.from("usage_events").delete().eq("id", row.id);
  } catch (error) {
    console.error("Failed to refund credits", error);
  }
}
