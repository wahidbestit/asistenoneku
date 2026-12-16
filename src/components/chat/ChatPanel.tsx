import type { ChatStatus, FileUIPart, UIMessage } from "ai";
import { Copy, Film, Loader2, Paperclip, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { MEDIA_TOOLS, MediaToolPart, UserFilePart } from "@/components/chat/MediaParts";
import { MAX_UPLOAD_BYTES, uploadAttachments } from "@/lib/media";

export const COMPOSER_ID = "asisten-composer";

function messageText(m: UIMessage) {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n").trim();
}

type Props = {
  messages: UIMessage[];
  status: ChatStatus;
  assistantName: string;
  onSend: (text: string, files?: FileUIPart[]) => void;
  onStop: () => void;
  onSpeak: (text: string) => void;
  disabled?: boolean;
};

export function ChatPanel({ messages, status, assistantName, onSend, onStop, onSpeak, disabled }: Props) {
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const waiting = busy && (last?.role === "user" || !last || (!messageText(last) && !last.parts.some((p) => MEDIA_TOOLS.includes(p.type))));
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: File; preview: string }[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => () => pending.forEach((p) => URL.revokeObjectURL(p.preview)), [pending]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next: { file: File; preview: string }[] = [];
    for (const file of Array.from(list)) {
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
        toast.error("Hanya gambar dan video yang bisa dikirim");
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`"${file.name}" lebih dari 50 MB`);
        continue;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    setPending((prev) => [...prev, ...next].slice(0, 4));
  }

  async function submit(text: string) {
    if (busy || disabled || uploading) return;
    if (!pending.length) {
      if (text) onSend(text);
      return;
    }
    setUploading(true);
    try {
      const parts = await uploadAttachments(pending.map((p) => p.file));
      onSend(text, parts);
      setPending([]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengunggah file");
      throw e;
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="gap-5 px-4 py-5">
          {messages.length === 0 && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Belum ada obrolan. Sapa {assistantName} lewat mic atau ketik di bawah 👇
            </div>
          )}
          {messages.map((m) => {
            const text = messageText(m);
            return (
              <Message key={m.id} from={m.role}>
                <MessageContent className="group-[.is-user]:rounded-2xl group-[.is-user]:rounded-br-md group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground text-[15px] leading-relaxed">
                  {m.parts.map((part, i) => {
                    if (part.type === "text") {
                      return m.role === "assistant" ? (
                        <MessageResponse key={i} isAnimating={busy && m.id === last?.id}>
                          {part.text}
                        </MessageResponse>
                      ) : (
                        <p key={i} className="whitespace-pre-wrap">{part.text}</p>
                      );
                    }
                    if (part.type === "file") return m.role === "user" ? <UserFilePart key={i} part={part} /> : null;
                    if (MEDIA_TOOLS.includes(part.type)) return <MediaToolPart key={i} part={part} />;
                    if (part.type.startsWith("tool-") && "state" in part) {
                      const tool = part as Extract<UIMessage["parts"][number], { type: `tool-${string}` }>;
                      return (
                        <Tool key={i} defaultOpen={false} className="mb-0 border-border bg-surface">
                          <ToolHeader
                            type={tool.type}
                            state={tool.state}
                            {...(tool.type === "tool-web_search" ? { title: "Cari di web" } : {})}
                          />
                          <ToolContent>
                            <ToolInput input={tool.input} />
                            <ToolOutput output={tool.output} errorText={tool.errorText} />
                          </ToolContent>
                        </Tool>
                      );
                    }
                    return null;
                  })}
                </MessageContent>
                {m.role === "assistant" && text && !(busy && m.id === last?.id) && (
                  <MessageActions className="opacity-60 transition group-hover:opacity-100">
                    <MessageAction tooltip="Dengarkan" onClick={() => onSpeak(text)}>
                      <Volume2 />
                    </MessageAction>
                    <MessageAction
                      tooltip="Salin"
                      onClick={() => {
                        void navigator.clipboard.writeText(text);
                        toast.success("Disalin");
                      }}
                    >
                      <Copy />
                    </MessageAction>
                  </MessageActions>
                )}
              </Message>
            );
          })}
          {waiting && (
            <Message from="assistant">
              <MessageContent>
                <Shimmer>{`${assistantName} sedang berpikir…`}</Shimmer>
              </MessageContent>
            </Message>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border p-3">
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <PromptInput
          onSubmit={({ text }) => submit(text.trim())}
          className="rounded-2xl border-border bg-background"
        >
          {pending.length > 0 && (
            <PromptInputHeader className="flex flex-wrap gap-2 p-2">
              {pending.map((p, i) => (
                <div key={p.preview} className="relative size-16 overflow-hidden rounded-lg border border-border bg-secondary">
                  {p.file.type.startsWith("video/") ? (
                    <>
                      <video src={p.preview} muted className="size-full object-cover" />
                      <Film className="absolute bottom-1 left-1 size-3.5 text-foreground" />
                    </>
                  ) : (
                    <img src={p.preview} alt={p.file.name} className="size-full object-cover" />
                  )}
                  <button
                    type="button"
                    aria-label="Hapus lampiran"
                    onClick={() => setPending((prev) => prev.filter((_, j) => j !== i))}
                    className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-background/90 text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </PromptInputHeader>
          )}
          <PromptInputTextarea id={COMPOSER_ID} placeholder={`Ketik pesan untuk ${assistantName}…`} disabled={disabled} />
          <PromptInputFooter className="justify-between">
            <PromptInputButton
              aria-label="Kirim foto atau video"
              onClick={() => fileInput.current?.click()}
              disabled={disabled || uploading || pending.length >= 4}
            >
              {uploading ? <Loader2 className="animate-spin" /> : <Paperclip />}
            </PromptInputButton>
            <PromptInputSubmit status={status} onStop={onStop} disabled={(disabled && !busy) || uploading} className="rounded-full" />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
