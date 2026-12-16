import { Check, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Label } from "@/components/ui/label";
import {
  DAFTAR_CORAK,
  loadCorak,
  saveCorak,
  subscribeCorak,
  type CorakId,
} from "@/lib/corak-theme";
import { cn } from "@/lib/utils";

type Props = {
  currentCorak?: CorakId;
  onSelect?: (id: CorakId) => void;
};

export function CorakSelector({ currentCorak, onSelect }: Props) {
  const [selected, setSelected] = useState<CorakId>(currentCorak ?? loadCorak());

  useEffect(() => {
    if (currentCorak) setSelected(currentCorak);
  }, [currentCorak]);

  useEffect(() => {
    return subscribeCorak((c) => setSelected(c));
  }, []);

  function handlePick(id: CorakId, name: string) {
    setSelected(id);
    saveCorak(id);
    onSelect?.(id);
    toast.success(`Motif latar diubah ke "${name}" ✨`);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <Label className="text-sm font-semibold flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-primary" /> Corak Motif Latar Belakang (Tema)
          </Label>
          <p className="text-xs text-muted-foreground mt-0.5">
            Pilih tekstur visual bernuansa khas Nusantara atau modern untuk seluruh tampilan aplikasi.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {DAFTAR_CORAK.map((c) => {
          const isActive = selected === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => handlePick(c.id, c.nama)}
              className={cn(
                "group relative flex flex-col items-start overflow-hidden rounded-2xl border p-3 text-left transition-all hover:scale-[1.02]",
                isActive
                  ? "border-primary bg-primary/10 shadow-glow"
                  : "border-border bg-background/60 hover:border-primary/40",
              )}
            >
              {/* Pattern Live Preview Box */}
              <div
                className={cn(
                  "h-14 w-full rounded-xl border border-border/60 relative overflow-hidden mb-2.5",
                  `corak-pattern-${c.id}`,
                  isActive ? "bg-surface-raised" : "bg-surface",
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent flex items-end p-1.5">
                  <span className="text-sm">{c.icon}</span>
                </div>
              </div>

              <div className="flex w-full items-start justify-between gap-1">
                <span className="text-xs font-semibold leading-snug">{c.nama}</span>
                {isActive && (
                  <span className="grid size-4 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-2.5" />
                  </span>
                )}
              </div>
              <span className="mt-1 text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                {c.sub}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
