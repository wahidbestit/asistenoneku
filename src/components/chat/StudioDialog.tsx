import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ImagePlus, Loader2, Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AssistantFace } from "@/components/avatar/AssistantFace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PERSONALITIES, VOICES } from "@/lib/assistant-options";
import { CHARACTERS } from "@/lib/characters";
import { CHAT_MODELS, VIDEO_MODELS } from "@/lib/model-options";
import { photoUrlQuery, saveSettings, settingsQuery, uploadAvatarPhoto, type AssistantSettings } from "@/lib/data";
import { CorakSelector } from "@/components/chat/CorakSelector";
import { LLMConfigPanel } from "@/components/chat/LLMConfigPanel";
import { loadLLMConfig, saveLLMConfig, type LLMConfig } from "@/lib/llm-config";
import { speak } from "@/lib/speech-player";
import { cn } from "@/lib/utils";

export function StudioDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const { data: saved } = useQuery(settingsQuery);
  const [draft, setDraft] = useState<AssistantSettings | null>(null);
  const [llmDraft, setLlmDraft] = useState<LLMConfig>(loadLLMConfig);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const previewAbort = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      if (saved) setDraft(saved);
      setLlmDraft(loadLLMConfig());
    }
    if (!open) previewAbort.current?.abort();
  }, [open, saved]);

  const { data: photoUrl } = useQuery(photoUrlQuery(draft?.photo_path ?? null));
  if (!draft) return null;
  const set = (patch: Partial<AssistantSettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Foto terlalu besar (maks 15MB).");
      return;
    }
    setUploading(true);
    try {
      const path = await uploadAvatarPhoto(file);
      set({ photo_path: path, avatar_type: "photo" });
      toast.success("Foto siap dipakai! Jangan lupa simpan.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengunggah foto");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function preview(voice: string) {
    previewAbort.current?.abort();
    if (previewing === voice) {
      setPreviewing(null);
      return;
    }
    const ctrl = new AbortController();
    previewAbort.current = ctrl;
    setPreviewing(voice);
    try {
      await speak(`Halo! Aku ${draft?.assistant_name || "Asisten One"}. Senang bisa ngobrol sama kamu!`, voice, { signal: ctrl.signal });
    } catch (e) {
      if (!ctrl.signal.aborted) toast.error(e instanceof Error ? e.message : "Gagal memutar suara");
    } finally {
      if (previewAbort.current === ctrl) setPreviewing(null);
    }
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const clean = { ...draft, assistant_name: draft.assistant_name.trim().slice(0, 40) || "Asisten One" };
      await saveSettings(clean);
      saveLLMConfig(llmDraft);
      queryClient.setQueryData(settingsQuery.queryKey, clean);
      toast.success(`${clean.assistant_name} sudah diperbarui ✨`);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  const appearance = {
    type: draft.avatar_type,
    characterId: draft.character_id,
    photoUrl: draft.avatar_type === "photo" ? (photoUrl ?? null) : null,
  } as const;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto border-border bg-surface p-0 sm:max-w-2xl scrollbar-thin">
        <div className="grid gap-0 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center justify-center gap-3 border-b border-border bg-background/60 bg-dots p-6 md:border-b-0 md:border-r">
            <AssistantFace appearance={appearance} state={previewing ? "speaking" : "idle"} className="w-40 md:w-44" />
            <p className="font-display text-xl font-semibold">{draft.assistant_name || "Asisten One"}</p>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Pratinjau</p>
          </div>

          <div className="p-6">
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-2xl">Studio Wajah</DialogTitle>
              <DialogDescription>Atur wajah, nama, kepribadian, suara, dan model AI asistenmu.</DialogDescription>
            </DialogHeader>

            <Tabs value={draft.avatar_type} onValueChange={(v) => set({ avatar_type: v as AssistantSettings["avatar_type"] })} className="mt-5">
              <TabsList className="grid w-full grid-cols-2 rounded-full bg-background p-1">
                <TabsTrigger value="character" className="rounded-full">Karakter</TabsTrigger>
                <TabsTrigger value="photo" className="rounded-full">Foto sendiri</TabsTrigger>
              </TabsList>
              <TabsContent value="character" className="mt-4">
                <div className="grid grid-cols-4 gap-2">
                  {CHARACTERS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => set({ character_id: c.id, avatar_type: "character" })}
                      className={cn(
                        "group relative rounded-2xl border bg-background p-2 text-center transition-all hover:-translate-y-0.5",
                        draft.character_id === c.id ? "border-primary shadow-glow" : "border-border hover:border-primary/40",
                      )}
                    >
                      <AssistantFace appearance={{ type: "character", characterId: c.id }} halo={false} className="w-full" />
                      <span className="mt-1 block text-sm font-semibold">{c.name}</span>
                      {draft.character_id === c.id && (
                        <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="photo" className="mt-4">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="flex w-full items-center gap-4 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4 text-left transition hover:bg-primary/10"
                >
                  <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-background">
                    {uploading ? <Loader2 className="size-6 animate-spin text-primary" /> : photoUrl ? <img src={photoUrl} alt="" className="size-full object-cover" /> : <ImagePlus className="size-6 text-primary" />}
                  </div>
                  <div>
                    <p className="font-semibold">{photoUrl ? "Ganti foto" : "Upload foto atau gambar karakter"}</p>
                    <p className="text-sm text-muted-foreground">Wajah menghadap depan paling bagus. JPG/PNG.</p>
                  </div>
                </button>
              </TabsContent>
            </Tabs>

            <div className="mt-6 grid gap-1.5">
              <Label htmlFor="assistant-name">Nama asisten</Label>
              <Input id="assistant-name" value={draft.assistant_name} maxLength={40} onChange={(e) => set({ assistant_name: e.target.value })} className="h-11 rounded-xl" />
            </div>

            <div className="mt-6">
              <Label>Kepribadian</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {PERSONALITIES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => set({ personality: p.id })}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-sm transition",
                      draft.personality === p.id ? "border-accent bg-accent/15 text-accent" : "border-border hover:border-accent/40",
                    )}
                  >
                    {p.emoji} {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <Label>Suara</Label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {VOICES.map((v) => (
                  <div
                    key={v.id}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border p-2 pl-3 transition",
                      draft.voice === v.id ? "border-primary bg-primary/10" : "border-border",
                    )}
                  >
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => set({ voice: v.id })}>
                      <span className="block text-sm font-semibold">{v.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{v.desc}</span>
                    </button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Dengar suara ${v.label}`} onClick={() => void preview(v.id)}>
                      {previewing === v.id ? <Square /> : <Play />}
                    </Button>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Telepon langsung memakai suara khusus real-time.</p>
            </div>

            <div className="mt-6 border-t border-border pt-6">
              <CorakSelector />
            </div>

            <div className="mt-6 border-t border-border pt-6">
              <LLMConfigPanel config={llmDraft} onChange={(patch) => setLlmDraft((prev) => ({ ...prev, ...patch }))} />
            </div>

            {llmDraft.provider === "gateway" && (
              <div className="mt-6">
                <Label>Model AI Cloud untuk jawaban</Label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {CHAT_MODELS.map((m) => (
                    <ModelCard key={m.id} label={m.label} desc={m.desc} active={draft.chat_model === m.id} onClick={() => set({ chat_model: m.id })} />
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6">
              <Label>Model AI untuk bikin video</Label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {VIDEO_MODELS.map((m) => (
                  <ModelCard
                    key={m.id}
                    label={m.label}
                    desc={`${m.desc} · ${m.credits} kredit`}
                    active={draft.video_model === m.id}
                    onClick={() => set({ video_model: m.id })}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Telepon langsung tetap memakai model suara real-time.</p>
            </div>

            <div className="mt-6 flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-semibold">Bacakan jawaban otomatis</p>
                <p className="text-xs text-muted-foreground">Asisten langsung bicara setiap selesai menjawab.</p>
              </div>
              <Switch checked={draft.auto_speak} onCheckedChange={(v) => set({ auto_speak: v })} />
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>Batal</Button>
              <Button variant="hero" onClick={() => void save()} disabled={saving || uploading}>
                {saving && <Loader2 className="animate-spin" />} Simpan
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModelCard({ label, desc, active, onClick }: { label: string; desc: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative rounded-xl border p-2.5 pl-3 text-left transition",
        active ? "border-primary bg-primary/10" : "border-border hover:border-primary/40",
      )}
    >
      <span className="block pr-5 text-sm font-semibold">{label}</span>
      <span className="block text-xs text-muted-foreground">{desc}</span>
      {active && (
        <span className="absolute right-2 top-2 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3" />
        </span>
      )}
    </button>
  );
}
