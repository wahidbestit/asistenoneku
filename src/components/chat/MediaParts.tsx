import { useQuery } from "@tanstack/react-query";
import type { UIMessage } from "ai";
import { Clapperboard, ExternalLink, ImageIcon, Search, Youtube } from "lucide-react";
import { useEffect, useState } from "react";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { FRAME_NAME, MEDIA_PREFIX, fetchVideoJob, mediaUrlQuery, type VideoJobStatus } from "@/lib/media";
import { cn } from "@/lib/utils";

type Part = UIMessage["parts"][number];
export const MEDIA_TOOLS = ["tool-buat_gambar", "tool-cari_gambar", "tool-cari_video", "tool-buat_video"];

function StoredImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const { data: url, isError } = useQuery(mediaUrlQuery(path));
  if (isError) return <div className="grid aspect-square w-full place-items-center rounded-xl bg-secondary text-xs text-muted-foreground">Gambar tidak tersedia</div>;
  if (!url) return <div className={cn("aspect-square w-full animate-pulse rounded-xl bg-secondary", className)} />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt={alt} loading="lazy" className={cn("w-full rounded-xl border border-border object-cover", className)} />
    </a>
  );
}

function StoredVideo({ path }: { path: string }) {
  const { data: url } = useQuery(mediaUrlQuery(path));
  if (!url) return <div className="aspect-video w-full animate-pulse rounded-xl bg-secondary" />;
  return <video src={url} controls playsInline className="w-full rounded-xl border border-border bg-background" />;
}

/** Photo/video the user sent. Extracted frames stay hidden. */
export function UserFilePart({ part }: { part: Extract<Part, { type: "file" }> }) {
  if (part.filename === FRAME_NAME || !part.url.startsWith(MEDIA_PREFIX)) return null;
  const path = part.url.slice(MEDIA_PREFIX.length);
  return (
    <div className="mb-1 w-64 max-w-full">
      {part.mediaType.startsWith("video/") ? <StoredVideo path={path} /> : <StoredImage path={path} alt={part.filename ?? "Gambar"} className="max-h-72" />}
    </div>
  );
}

function Label({ icon: Icon, children }: { icon: typeof ImageIcon; children: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
      <Icon className="size-3.5" /> {children}
    </div>
  );
}

function YouTubeList({ videos }: { videos: { id: string; title: string }[] }) {
  const [active, setActive] = useState(videos[0]?.id ?? "");
  if (!videos.length) return <p className="text-sm text-muted-foreground">Video tidak ditemukan 😅</p>;
  return (
    <div className="space-y-2">
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-background">
        <iframe
          key={active}
          src={`https://www.youtube-nocookie.com/embed/${active}?rel=0`}
          title="Video YouTube"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="size-full"
        />
      </div>
      <div className="flex flex-col gap-1">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setActive(v.id)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-secondary",
              v.id === active && "bg-secondary text-foreground",
            )}
          >
            <img src={`https://i.ytimg.com/vi/${v.id}/default.jpg`} alt="" className="h-9 w-12 shrink-0 rounded object-cover" />
            <span className="line-clamp-2">{v.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function VideoJob({ jobId }: { jobId: string }) {
  const [state, setState] = useState<VideoJobStatus>({ status: "queued" });
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const next = await fetchVideoJob(jobId).catch(() => ({ status: "in_progress" }) as VideoJobStatus);
      if (!alive) return;
      setState(next);
      if (next.status !== "completed" && next.status !== "failed") timer = setTimeout(() => void tick(), 7000);
    };
    void tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [jobId]);
  if (state.status === "completed" && state.url) return <video src={state.url} controls playsInline className="w-full rounded-xl border border-border bg-background" />;
  if (state.status === "failed") return <p className="text-sm text-destructive">{state.error ?? "Video gagal dibuat."}</p>;
  return (
    <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center">
      <div className="space-y-2">
        <Clapperboard className="mx-auto size-8 animate-pulse text-primary" />
        <Shimmer>{`Sedang membuat video${state.progress ? ` · ${Math.round(state.progress)}%` : ""}…`}</Shimmer>
        <p className="text-xs text-muted-foreground">Biasanya 1-3 menit. Kamu boleh lanjut ngobrol.</p>
      </div>
    </div>
  );
}

const PENDING: Record<string, string> = {
  "tool-buat_gambar": "Sedang menggambar…",
  "tool-cari_gambar": "Mencari foto…",
  "tool-cari_video": "Mencari video…",
  "tool-buat_video": "Menyiapkan video…",
};

/** Renders the assistant's media tools (generated images, photo search, YouTube, generated video). */
export function MediaToolPart({ part }: { part: Part }) {
  if (!("state" in part)) return null;
  const tool = part as Extract<Part, { type: `tool-${string}` }>;
  if (tool.state === "output-error") return <p className="my-1 text-sm text-destructive">{tool.errorText || "Gagal memproses media."}</p>;
  if (tool.state !== "output-available") return <Shimmer className="my-1 text-sm">{PENDING[tool.type] ?? "Memproses…"}</Shimmer>;
  const out = tool.output as Record<string, unknown>;

  if (tool.type === "tool-buat_gambar") {
    return (
      <div className="my-2 w-full max-w-sm">
        <Label icon={ImageIcon}>Gambar buatan AI</Label>
        <StoredImage path={String(out["path"])} alt={String(out["prompt"] ?? "Gambar AI")} />
      </div>
    );
  }
  if (tool.type === "tool-cari_gambar") {
    const images = (out["images"] as { title: string; thumb: string; page: string }[] | undefined) ?? [];
    return (
      <div className="my-2 w-full">
        <Label icon={Search}>Foto dari internet · Wikimedia Commons</Label>
        {images.length === 0 ? (
          <p className="text-sm text-muted-foreground">Foto tidak ditemukan 😅</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {images.map((img) => (
              <a key={img.page} href={img.page} target="_blank" rel="noreferrer" className="group/img relative block overflow-hidden rounded-xl border border-border">
                <img src={img.thumb} alt={img.title} loading="lazy" className="aspect-square w-full object-cover transition group-hover/img:scale-105" />
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-background/80 px-1.5 py-1 text-[10px] text-foreground opacity-0 transition group-hover/img:opacity-100">
                  <ExternalLink className="size-3 shrink-0" /> <span className="truncate">{img.title}</span>
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (tool.type === "tool-cari_video") {
    return (
      <div className="my-2 w-full">
        <Label icon={Youtube}>Video YouTube</Label>
        <YouTubeList videos={(out["videos"] as { id: string; title: string }[] | undefined) ?? []} />
      </div>
    );
  }
  if (tool.type === "tool-buat_video") {
    return (
      <div className="my-2 w-full max-w-md">
        <Label icon={Clapperboard}>Video buatan AI</Label>
        <VideoJob jobId={String(out["jobId"])} />
      </div>
    );
  }
  return null;
}
