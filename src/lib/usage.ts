// Browser-safe daily quota rules shared by the usage panel and the server checks.
export const DAILY_CREDIT_LIMIT = 100;

export type UsageKind = "pesan" | "gambar" | "video" | "telepon";

/** Credits charged per action. Video cost depends on the chosen video model (see model-options). */
export const CREDIT_COSTS: Record<Exclude<UsageKind, "video">, number> = {
  pesan: 1,
  gambar: 5,
  telepon: 5,
};

export const USAGE_LABELS: Record<UsageKind, string> = {
  pesan: "pesan",
  gambar: "gambar",
  video: "video",
  telepon: "telepon",
};

/** Start of the current day in WIB (UTC+7, no DST), as a Date. */
export function wibDayStart(now = new Date()) {
  const WIB_OFFSET = 7 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + WIB_OFFSET);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - WIB_OFFSET);
}

export type UsageRow = { kind: string; credits: number };

export type UsageSummary = {
  used: number;
  remaining: number;
  limit: number;
  counts: Partial<Record<UsageKind, number>>;
};

export function summarizeUsage(rows: UsageRow[], limit = DAILY_CREDIT_LIMIT): UsageSummary {
  const counts: Partial<Record<UsageKind, number>> = {};
  let used = 0;
  for (const r of rows) {
    used += r.credits;
    const k = r.kind as UsageKind;
    if (k in USAGE_LABELS) counts[k] = (counts[k] ?? 0) + 1;
  }
  return { used, remaining: Math.max(0, limit - used), limit, counts };
}

export const QUOTA_MESSAGE = `Kredit harian kamu (${DAILY_CREDIT_LIMIT}) sudah habis. Jatahnya terisi lagi besok pukul 00:00 WIB ya 🌙`;
