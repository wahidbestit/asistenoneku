import { AssistantFace } from "@/components/avatar/AssistantFace";
import { cn } from "@/lib/utils";

export function BrandMark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="relative size-9 rounded-xl bg-surface-raised ring-1 ring-primary/30">
        <AssistantFace appearance={{ type: "character", characterId: "robo" }} halo={false} className="size-full" />
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-success ring-2 ring-background" />
      </div>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-wide">
          ASISTEN <span className="text-gradient-primary">ONE</span>
        </span>
      )}
    </div>
  );
}
