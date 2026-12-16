import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { createThread, deleteThread, threadsQuery } from "@/lib/data";
import { cn } from "@/lib/utils";

export function ThreadList({ activeId, onNavigate }: { activeId: string; onNavigate?: () => void }) {
  const { data: threads = [] } = useQuery(threadsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  async function newThread() {
    setCreating(true);
    try {
      const id = await createThread();
      await queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey });
      onNavigate?.();
      await navigate({ to: "/chat/$threadId", params: { threadId: id } });
    } catch {
      toast.error("Gagal membuat obrolan baru");
    } finally {
      setCreating(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteThread(id);
      const rest = threads.filter((t) => t.id !== id);
      queryClient.setQueryData(threadsQuery.queryKey, rest);
      if (id === activeId) {
        onNavigate?.();
        if (rest[0]) await navigate({ to: "/chat/$threadId", params: { threadId: rest[0].id } });
        else await navigate({ to: "/chat" });
      }
    } catch {
      toast.error("Gagal menghapus obrolan");
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <Button variant="hero" className="w-full" onClick={() => void newThread()} disabled={creating}>
          <Plus /> Obrolan baru
        </Button>
      </div>
      <p className="px-4 pb-1 pt-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Riwayat</p>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4 scrollbar-thin">
        {threads.map((t) => (
          <div
            key={t.id}
            className={cn(
              "group flex items-center gap-1 rounded-xl pr-1 transition",
              t.id === activeId ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
            )}
          >
            <Link
              to="/chat/$threadId"
              params={{ threadId: t.id }}
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-sm"
            >
              <MessageSquare className={cn("size-4 shrink-0", t.id === activeId ? "text-primary" : "text-muted-foreground")} />
              <span className="truncate">{t.title}</span>
            </Link>
            <Button
              size="icon-sm"
              variant="ghost"
              className="opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
              aria-label={`Hapus ${t.title}`}
              onClick={() => void remove(t.id)}
            >
              <Trash2 className="text-muted-foreground" />
            </Button>
          </div>
        ))}
      </nav>
    </div>
  );
}
