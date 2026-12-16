import { useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";

import { usageQuery } from "@/lib/data";
import { VIDEO_MODELS } from "@/lib/model-options";
import { CREDIT_COSTS, DAILY_CREDIT_LIMIT, USAGE_LABELS, type UsageKind } from "@/lib/usage";
import { cn } from "@/lib/utils";

const videoMin = Math.min(...VIDEO_MODELS.map((m) => m.credits));
const videoMax = Math.max(...VIDEO_MODELS.map((m) => m.credits));
const COSTS_TEXT = `Biaya: pesan ${CREDIT_COSTS.pesan} · gambar ${CREDIT_COSTS.gambar} · telepon ${CREDIT_COSTS.telepon} · video ${videoMin}–${videoMax} kredit`;

/** Scrolling strip showing today's remaining credits, usage and the daily limit. */
export function UsageTicker({ className }: { className?: string }) {
  const { data: usage, isPending } = useQuery(usageQuery);

  let items: string[];
  if (isPending) items = ["Memuat kredit harian…"];
  else if (!usage)
    items = [
      `Setiap akun dapat ${DAILY_CREDIT_LIMIT} kredit gratis per hari`,
      COSTS_TEXT,
      "Jatah terisi lagi setiap pukul 00:00 WIB",
      "Masuk untuk melihat sisa kreditmu",
    ];
  else {
    const breakdown = (Object.entries(usage.counts ?? {}) as [UsageKind, number][])
      .map(([k, n]) => `${n} ${USAGE_LABELS[k]}`)
      .join(" · ");
    items = [
      `Sisa kredit hari ini: ${usage.remaining}`,
      `Pemakaian hari ini: ${usage.used} kredit${breakdown ? ` (${breakdown})` : ""}`,
      `Batas pemakaian: ${usage.limit} kredit per hari`,
      COSTS_TEXT,
      "Terisi lagi pukul 00:00 WIB",
    ];
  }

  const pct = usage ? Math.round((usage.remaining / usage.limit) * 100) : 100;
  const low = usage ? usage.remaining <= usage.limit * 0.15 : false;

  return (
    <div
      className={cn("flex h-9 items-center gap-3 overflow-hidden border-b border-border bg-surface/80 text-xs", className)}
      role="status"
      aria-label={items.join(". ")}
    >
      <div className="flex shrink-0 items-center gap-2 border-r border-border pl-3 pr-3 md:pl-5">
        <Coins className={cn("size-4", low ? "text-destructive" : "text-accent")} />
        {usage ? (
          <>
            <span className={cn("font-mono font-semibold", low ? "text-destructive" : "text-foreground")}>
              {usage.remaining}/{usage.limit}
            </span>
            <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-background sm:block">
              <span className={cn("block h-full rounded-full", low ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
            </span>
          </>
        ) : (
          <span className="font-mono font-semibold">Kredit harian</span>
        )}
      </div>
      <div className="relative min-w-0 flex-1 overflow-hidden" aria-hidden>
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap text-muted-foreground motion-reduce:animate-none">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex gap-10">
              {items.map((t) => (
                <span key={t} className="inline-flex items-center gap-2">
                  <span className="size-1 rounded-full bg-primary/70" />
                  {t}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
