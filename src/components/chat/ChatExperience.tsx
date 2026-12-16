import { useChat } from "@ai-sdk/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { Keyboard, LogOut, Menu, MessagesSquare, Mic, MicOff, Palette, Phone, PhoneOff, Square, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AssistantFace, VoiceBars, type FaceState } from "@/components/avatar/AssistantFace";
import { BrandMark } from "@/components/BrandMark";
import { ChatPanel, COMPOSER_ID } from "@/components/chat/ChatPanel";
import { StudioDialog } from "@/components/chat/StudioDialog";
import { ThreadList } from "@/components/chat/ThreadList";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";
import { disableGuestMode, isGuestMode } from "@/lib/auth-local";
import { getAccessToken } from "@/lib/auth-token";
import { photoUrlQuery, saveLiveTranscript, settingsQuery, threadMessagesQuery, threadsQuery, usageQuery } from "@/lib/data";
import { UsageTicker } from "@/components/usage/UsageTicker";
import { DAFTAR_CORAK, loadCorak, subscribeCorak, type CorakId } from "@/lib/corak-theme";
import { loadLLMConfig, subscribeLLMConfig, type LLMConfig } from "@/lib/llm-config";
import { startRecording, transcribe, type Recording } from "@/lib/recorder";
import { speak, speakableText } from "@/lib/speech-player";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "Bagaimana cuaca Jakarta hari ini?",
  "Ceritain fakta unik tentang Indonesia",
  "Bantu bikin jadwal belajar minggu ini",
  "Kasih ide nama kucing yang lucu",
];

type VoicePhase = "idle" | "recording" | "transcribing";
type CaptionRow = { role: "user" | "assistant"; text: string };

function lastAssistantText(messages: UIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== "assistant") continue;
    const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
    if (text) return text;
  }
  return "";
}

function formatElapsed(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function ChatExperience({ threadId, initialMessages }: { threadId: string; initialMessages: UIMessage[] }) {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const { data: photoUrl } = useQuery(photoUrlQuery(settings?.avatar_type === "photo" ? settings.photo_path : null));
  const name = settings?.assistant_name ?? "Asisten One";
  const voice = settings?.voice ?? "Kore";

  const levelRef = useRef(0);
  const [studioOpen, setStudioOpen] = useState(false);
  const [threadsOpen, setThreadsOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [interim, setInterim] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(loadLLMConfig);
  const [corak, setCorak] = useState<CorakId>(loadCorak);
  const recordingRef = useRef<Recording | null>(null);
  const speakAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    return subscribeLLMConfig((next) => setLlmConfig(next));
  }, []);

  useEffect(() => {
    return subscribeCorak((next) => setCorak(next));
  }, []);

  useEffect(() => {
    if (settings) setAutoSpeak(settings.auto_speak);
  }, [settings]);

  // ---------- Text-to-speech ----------
  const stopSpeaking = useCallback(() => {
    speakAbort.current?.abort();
    speakAbort.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    levelRef.current = 0;
  }, []);

  const speakText = useCallback(
    async (text: string) => {
      stopSpeaking();
      const ctrl = new AbortController();
      speakAbort.current = ctrl;
      setSpeaking(true);
      try {
        await speak(text, voice, {
          signal: ctrl.signal,
          onLevel: (l) => {
            if (speakAbort.current === ctrl) levelRef.current = l;
          },
        });
      } catch (e) {
        if (!ctrl.signal.aborted) {
          // Fallback to browser SpeechSynthesis (Web Speech API) for offline / local LLM
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            try {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(speakableText(text));
              utterance.lang = "id-ID";
              levelRef.current = 0.4;
              utterance.onend = () => {
                levelRef.current = 0;
                setSpeaking(false);
              };
              utterance.onerror = () => {
                levelRef.current = 0;
                setSpeaking(false);
              };
              window.speechSynthesis.speak(utterance);
              return;
            } catch {
              /* ignore and toast */
            }
          }
          toast.error(e instanceof Error ? e.message : "Suara gagal diputar");
        }
      } finally {
        if (speakAbort.current === ctrl) {
          speakAbort.current = null;
          setSpeaking(false);
          levelRef.current = 0;
        }
      }
    },
    [voice, stopSpeaking],
  );

  useEffect(() => () => speakAbort.current?.abort(), []);

  // ---------- Chat ----------
  const autoSpeakRef = useRef(autoSpeak);
  autoSpeakRef.current = autoSpeak;
  const speakRef = useRef(speakText);
  speakRef.current = speakText;

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: async () => ({
          Authorization: `Bearer ${await getAccessToken()}`,
          "x-llm-provider": llmConfig.provider,
          "x-gemini-key": llmConfig.geminiApiKey || "",
          "x-gemini-model": llmConfig.geminiModel || "",
          "x-local-endpoint": llmConfig.localEndpoint || "",
          "x-local-model": llmConfig.localModel || "",
        }),
        body: { threadId, llmConfig },
      }),
    [threadId, llmConfig],
  );

  const { messages, sendMessage, status, stop, setMessages } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (error) => {
      let msg = error.message;
      try {
        msg = (JSON.parse(error.message) as { message?: string }).message ?? msg;
      } catch {
        /* not JSON */
      }
      toast.error(msg || "Gagal mendapatkan jawaban. Coba lagi ya.");
      void queryClient.invalidateQueries({ queryKey: usageQuery.queryKey });
    },
    onFinish: ({ message }) => {
      void queryClient.invalidateQueries({ queryKey: usageQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: threadMessagesQuery(threadId).queryKey });
      const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
      if (autoSpeakRef.current && text) void speakRef.current(text);
    },
  });

  useEffect(() => {
    if (isGuestMode() && messages.length > 0) {
      try {
        localStorage.setItem(`asistenone_guest_msg_${threadId}`, JSON.stringify(messages));
        const savedThreads = localStorage.getItem("asistenone_guest_threads");
        if (savedThreads) {
          const list = JSON.parse(savedThreads);
          const target = list.find((t: any) => t.id === threadId);
          if (target) {
            const firstUser = messages.find((m) => m.role === "user");
            const firstText = firstUser?.parts.find((p) => p.type === "text")?.text;
            if (firstText && (target.title === "Obrolan baru" || target.title === "Obrolan Utama")) {
              target.title = firstText.slice(0, 40);
            }
            target.updated_at = new Date().toISOString();
            localStorage.setItem("asistenone_guest_threads", JSON.stringify(list));
          }
        }
      } catch {}
    }
  }, [threadId, messages]);

  const busy = status === "submitted" || status === "streaming";

  const send = useCallback(
    (text: string, files?: FileUIPart[]) => {
      stopSpeaking();
      if (files?.length) void sendMessage(text ? { text, files } : { files });
      else void sendMessage({ text });
    },
    [sendMessage, stopSpeaking],
  );

  // ---------- Push-to-talk ----------
  const finishRecording = useCallback(async () => {
    const rec = recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;
    setPhase("transcribing");
    try {
      const file = await rec.stop();
      const text = await transcribe(file, setInterim);
      setInterim(text);
      send(text);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengenali suara");
    } finally {
      setPhase("idle");
      setTimeout(() => setInterim(""), 400);
    }
  }, [send]);

  const toggleMic = useCallback(async () => {
    if (phase === "recording") return void finishRecording();
    if (phase === "transcribing") return;
    stopSpeaking();
    if (busy) void stop();
    try {
      setInterim("");
      recordingRef.current = await startRecording({
        onLevel: (l) => {
          levelRef.current = l;
        },
        onSilence: () => void finishRecording(),
      });
      setPhase("recording");
    } catch {
      toast.error("Izinkan akses mikrofon dulu ya 🎙️");
    }
  }, [phase, busy, stop, stopSpeaking, finishRecording]);

  useEffect(() => () => recordingRef.current?.cancel(), []);

  // ---------- Live call ----------
  const [captions, setCaptions] = useState<CaptionRow[]>([]);
  const captionsRef = useRef<CaptionRow[]>([]);
  const [elapsed, setElapsed] = useState(0);

  const onLiveEvent = useCallback(
    async (event: LiveEvent) => {
      if (event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
        const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
        const raw = event["delta"];
        const delta = typeof raw === "string" ? raw : "";
        if (!delta) return;
        const rows = [...captionsRef.current];
        const last = rows.at(-1);
        if (last && last.role === role) rows[rows.length - 1] = { role, text: last.text + delta };
        else rows.push({ role, text: delta.trimStart() });
        captionsRef.current = rows;
        setCaptions(rows);
      } else if (event.type === "app.closed") {
        const rows = captionsRef.current.map((r) => ({ ...r, text: r.text.trim() })).filter((r) => r.text);
        captionsRef.current = [];
        setCaptions([]);
        if (rows.length) {
          try {
            const saved = await saveLiveTranscript(threadId, rows);
            setMessages((prev) => [...prev, ...saved]);
            void queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey });
            void queryClient.invalidateQueries({ queryKey: threadMessagesQuery(threadId).queryKey });
          } catch {
            toast.error("Transkrip panggilan gagal disimpan");
          }
        }
      }
    },
    [threadId, setMessages, queryClient],
  );

  const live = useLiveVoice({
    onEvent: onLiveEvent,
    getStartFields: async () => ({ token: await getAccessToken(), threadId }),
  });
  const liveActive = live.status === "connecting" || live.status === "connected" || live.status === "stopping";

  useEffect(() => {
    if (live.error) toast.error(live.error);
  }, [live.error]);

  useEffect(() => {
    if (live.status !== "connected") return;
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [live.status]);

  // Meter the remote voice so the face moves with it.
  useEffect(() => {
    if (live.status !== "connected") return;
    const audio = live.audioRef.current;
    if (!audio) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    const data = new Uint8Array(analyser.fftSize);
    let stream: MediaStream | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let raf = 0;
    const tick = () => {
      const current = audio.srcObject instanceof MediaStream ? audio.srcObject : null;
      if (current && current !== stream && current.getAudioTracks().length) {
        source?.disconnect();
        stream = current;
        source = ctx.createMediaStreamSource(current);
        source.connect(analyser);
      }
      if (source) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        levelRef.current = Math.min(1, Math.sqrt(sum / data.length) * 4);
      }
      raf = requestAnimationFrame(tick);
    };
    void ctx.resume().catch(() => undefined);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      source?.disconnect();
      levelRef.current = 0;
      void ctx.close().catch(() => undefined);
    };
  }, [live.status, live.audioRef]);

  const [liveTalking, setLiveTalking] = useState(false);
  useEffect(() => {
    if (live.status !== "connected") return setLiveTalking(false);
    const id = setInterval(() => setLiveTalking(levelRef.current > 0.06), 150);
    return () => clearInterval(id);
  }, [live.status]);

  function startCall() {
    stopSpeaking();
    recordingRef.current?.cancel();
    recordingRef.current = null;
    setPhase("idle");
    if (busy) void stop();
    captionsRef.current = [];
    setCaptions([]);
    live.start();
  }

  // ---------- Face state ----------
  const streamingText = status === "streaming" && lastAssistantText(messages.slice(-1)).length > 0;
  let faceState: FaceState = "idle";
  if (liveActive) faceState = live.status === "connected" ? (liveTalking ? "speaking" : "listening") : "thinking";
  else if (phase === "recording") faceState = "listening";
  else if (speaking) faceState = "speaking";
  else if (phase === "transcribing" || status === "submitted" || (status === "streaming" && autoSpeak)) faceState = "thinking";
  else if (streamingText) faceState = "speaking";

  const stateLabel: Record<FaceState, string> = {
    idle: "Siaga",
    listening: liveActive ? "Mendengarkan" : "Mendengarkan… (diam sebentar untuk kirim)",
    thinking: liveActive ? "Menghubungkan…" : phase === "transcribing" ? "Menangkap suaramu…" : "Berpikir…",
    speaking: "Berbicara",
  };

  const bubble = liveActive
    ? captions.slice(-2)
    : interim
      ? [{ role: "user" as const, text: interim }]
      : (() => {
          const t = lastAssistantText(messages);
          return t ? [{ role: "assistant" as const, text: t.length > 240 ? "…" + t.slice(-240) : t }] : [];
        })();

  const appearance = {
    type: settings?.avatar_type ?? "character",
    characterId: settings?.character_id ?? "robo",
    photoUrl: photoUrl ?? null,
  } as const;

  async function signOut() {
    live.stop();
    stopSpeaking();
    await queryClient.cancelQueries();
    queryClient.clear();
    disableGuestMode();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  function openKeyboard() {
    if (isMobile) setPanelOpen(true);
    else document.getElementById(COMPOSER_ID)?.focus();
  }

  const panel = (
    <ChatPanel
      messages={messages}
      status={status}
      assistantName={name}
      onSend={send}
      onStop={() => void stop()}
      onSpeak={(t) => void speakText(t)}
      disabled={liveActive}
    />
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <audio ref={live.audioRef} controls className="sr-only" aria-hidden />

      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border px-3 md:px-5">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Daftar obrolan" onClick={() => setThreadsOpen(true)}>
            <Menu />
          </Button>
          <BrandMark compact={isMobile} />
          <div className="hidden flex-col sm:flex">
            <span className="w-fit rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
              {liveActive ? "Telepon aktif" : "Online / Siaga"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Active LLM Provider Pill */}
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs transition hover:border-primary/50"
            title="Klik untuk ubah model AI / API key"
          >
            <span
              className={cn(
                "size-2 rounded-full",
                llmConfig.provider === "gemini"
                  ? "bg-blue-500 animate-pulse"
                  : llmConfig.provider === "local"
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-primary",
              )}
            />
            <span className="font-mono text-[11px] font-medium hidden xs:inline">
              {llmConfig.provider === "gemini"
                ? `Gemini (${llmConfig.geminiModel})`
                : llmConfig.provider === "local"
                  ? `Lokal (${llmConfig.localModel})`
                  : "Cloud AI"}
            </span>
            <span className="font-mono text-[11px] font-medium xs:hidden">
              {llmConfig.provider === "gemini" ? "Gemini" : llmConfig.provider === "local" ? "Lokal" : "Cloud"}
            </span>
          </button>

          {/* Active Corak Motif Pill */}
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="hidden sm:flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs transition hover:border-primary/50"
            title="Klik untuk ubah motif corak tema latar belakang"
          >
            <span>{DAFTAR_CORAK.find((c) => c.id === corak)?.icon ?? "🏛"}</span>
            <span className="font-mono text-[11px] font-medium">
              {DAFTAR_CORAK.find((c) => c.id === corak)?.nama.split(" ")[0] ?? "Batik"}
            </span>
          </button>

          <Button variant="warm" size="sm" onClick={() => setStudioOpen(true)}>
            <Palette /> <span className="hidden sm:inline">Studio Wajah</span>
          </Button>
          <Button variant="control" size="icon" aria-label="Keluar" onClick={() => void signOut()}>
            <LogOut />
          </Button>
        </div>
      </header>
      <UsageTicker className="shrink-0" />

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-72 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
          <ThreadList activeId={threadId} />
        </aside>

        <main className="relative flex min-w-0 flex-1 flex-col items-center overflow-hidden bg-dots">
          <div className="pointer-events-none absolute inset-0 bg-stage" />

          <div className="relative flex min-h-0 w-full flex-1 flex-col items-center justify-center px-4 pt-4">
            <div className="mb-2 flex items-center gap-2 rounded-full border border-border glass px-3 py-1">
              <span
                className={cn(
                  "size-2 rounded-full",
                  faceState === "listening" ? "bg-accent" : faceState === "thinking" ? "bg-coral animate-pulse" : faceState === "speaking" ? "bg-primary" : "bg-success",
                )}
              />
              <span className="font-mono text-xs text-muted-foreground">
                {name} · {stateLabel[faceState]}
                {live.status === "connected" && ` · ${formatElapsed(elapsed)}`}
              </span>
            </div>

            <AssistantFace appearance={appearance} state={faceState} levelRef={levelRef} className="w-[min(72vw,46vh,440px)]" />

            <div className="relative -mt-2 flex min-h-[5.5rem] w-full max-w-xl flex-col items-center justify-start gap-2">
              {bubble.length > 0 ? (
                bubble.map((b, i) => (
                  <p
                    key={i}
                    className={cn(
                      "max-w-full rounded-2xl border px-4 py-2 text-center text-[15px] leading-snug shadow-card animate-rise",
                      b.role === "user" ? "border-accent/30 bg-accent/10 text-foreground" : "border-border glass",
                    )}
                  >
                    {b.text}
                  </p>
                ))
              ) : messages.length === 0 ? (
                <div className="flex max-w-xl flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <Button key={s} variant="chip" size="sm" onClick={() => send(s)} disabled={busy || liveActive}>
                      {s}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="relative w-full shrink-0 border-t border-border glass px-4 pb-4 pt-3">
            {liveActive ? (
              <div className="flex items-center justify-center gap-5">
                <Button
                  variant="control"
                  size="icon-lg"
                  aria-label={live.muted ? "Nyalakan mic" : "Matikan mic"}
                  onClick={() => live.setMuted(!live.muted)}
                  disabled={live.status !== "connected"}
                >
                  {live.muted ? <MicOff /> : <Mic />}
                </Button>
                <div className="flex flex-col items-center gap-1">
                  <Button variant="hangup" size="icon-xl" aria-label="Akhiri panggilan" onClick={live.stop} disabled={live.status === "stopping"}>
                    <PhoneOff />
                  </Button>
                </div>
                <VoiceBars levelRef={levelRef} active={live.status === "connected"} className="w-12 justify-center" />
              </div>
            ) : (
              <div className="flex items-center justify-center gap-3 sm:gap-5">
                <Button variant="control" size="icon-lg" aria-label="Ketik pesan" onClick={openKeyboard}>
                  <Keyboard />
                </Button>
                <Button
                  variant="control"
                  size="icon-lg"
                  aria-label={autoSpeak ? "Matikan suara jawaban" : "Nyalakan suara jawaban"}
                  onClick={() => {
                    if (speaking) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                >
                  {autoSpeak ? <Volume2 /> : <VolumeX className="text-muted-foreground" />}
                </Button>
                <div className="relative">
                  {phase === "recording" && <span className="absolute inset-0 rounded-full bg-accent/40 animate-pulse-ring" />}
                  <Button
                    variant="mic"
                    size="icon-xl"
                    className={cn(phase === "recording" && "bg-gradient-warm shadow-warm")}
                    aria-label={phase === "recording" ? "Selesai bicara" : "Bicara"}
                    onClick={() => void toggleMic()}
                    disabled={phase === "transcribing"}
                  >
                    {phase === "recording" ? <Square /> : <Mic />}
                  </Button>
                </div>
                <Button variant="live" size="icon-lg" aria-label="Telepon langsung" onClick={startCall}>
                  <Phone />
                </Button>
                <Button variant="control" size="icon-lg" className="lg:hidden" aria-label="Riwayat obrolan" onClick={() => setPanelOpen(true)}>
                  <MessagesSquare />
                </Button>
                {speaking && (
                  <Button variant="control" size="icon-lg" className="hidden lg:inline-flex" aria-label="Hentikan suara" onClick={stopSpeaking}>
                    <Square />
                  </Button>
                )}
              </div>
            )}
            <p className="mt-2 text-center font-mono text-[11px] text-muted-foreground">
              {liveActive
                ? live.status === "connecting"
                  ? "📞 Menyambungkan panggilan…"
                  : live.playbackBlocked
                    ? "Ketuk untuk memutar suara"
                    : "📞 Bicara langsung kapan saja — kamu bisa menyela"
                : phase === "recording"
                  ? "🎙️ Aku mendengarkan… diam sebentar atau ketuk untuk kirim"
                  : "💡 Ketuk mic untuk bicara, atau tombol telepon untuk ngobrol langsung"}
            </p>
            {live.playbackBlocked && (
              <div className="mt-2 flex justify-center">
                <Button variant="chip" size="sm" onClick={live.resumePlayback}>
                  Putar suara
                </Button>
              </div>
            )}
          </div>
        </main>

        <aside className="hidden w-[400px] shrink-0 border-l border-border bg-surface lg:flex lg:flex-col xl:w-[440px]">
          <div className="flex h-12 items-center border-b border-border px-4">
            <span className="font-display font-semibold">Riwayat Obrolan</span>
            <span className="ml-2 rounded-full bg-secondary px-2 text-xs text-muted-foreground">{messages.length}</span>
          </div>
          {!isMobile && panel}
        </aside>
      </div>

      <Sheet open={threadsOpen} onOpenChange={setThreadsOpen}>
        <SheetContent side="left" className="w-80 border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Daftar obrolan</SheetTitle>
          <div className="h-full pt-10">
            <ThreadList activeId={threadId} onNavigate={() => setThreadsOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      {isMobile && (
        <Drawer open={panelOpen} onOpenChange={setPanelOpen}>
          <DrawerContent className="h-[85dvh] border-border bg-surface">
            <DrawerTitle className="px-4 pt-2 font-display">Riwayat Obrolan ({messages.length})</DrawerTitle>
            <div className="min-h-0 flex-1">{panel}</div>
          </DrawerContent>
        </Drawer>
      )}

      <StudioDialog open={studioOpen} onOpenChange={setStudioOpen} />
    </div>
  );
}
