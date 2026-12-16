import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, Globe2, MessageCircleHeart, Mic, PhoneCall } from "lucide-react";
import { useEffect, useState } from "react";

import { AssistantFace, type FaceState } from "@/components/avatar/AssistantFace";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { UsageTicker } from "@/components/usage/UsageTicker";
import { CHARACTERS } from "@/lib/characters";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Asisten One — Teman ngobrol AI berbahasa Indonesia" },
      {
        name: "description",
        content: "Ngobrol santai pakai suara dengan asisten AI yang wajahnya bisa kamu pilih atau ganti dengan fotomu sendiri.",
      },
      { property: "og:title", content: "Asisten One — Teman ngobrol AI berbahasa Indonesia" },
      {
        property: "og:description",
        content: "Ngobrol santai pakai suara dengan asisten AI yang wajahnya bisa kamu pilih atau ganti dengan fotomu sendiri.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const DEMO: { state: FaceState; text: string }[] = [
  { state: "speaking", text: "Halo! Aku Asisten One. Mau ngobrol apa hari ini? 😊" },
  { state: "listening", text: "Aku dengerin kok, ceritain aja…" },
  { state: "thinking", text: "Hmm, sebentar ya, aku pikirin dulu…" },
  { state: "speaking", text: "Besok di Jakarta cerah berawan, jangan lupa bawa minum ya!" },
];

const FEATURES = [
  { icon: Camera, title: "Wajah bisa diatur", desc: "Pilih karakter lucu atau upload fotomu sendiri." },
  { icon: Mic, title: "Ngobrol pakai suara", desc: "Tekan mic, bicara, lalu dengar jawabannya." },
  { icon: PhoneCall, title: "Telepon langsung", desc: "Obrolan real-time yang bisa disela, natural banget." },
  { icon: Globe2, title: "Tanya apa aja", desc: "Pelajaran, ide, curhat, sampai info terkini." },
];

function Landing() {
  const [step, setStep] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % DEMO.length), 3200);
    return () => clearInterval(id);
  }, []);
  const demo = DEMO[step] ?? DEMO[0]!;

  return (
    <div className="min-h-screen bg-background bg-dots">
      <UsageTicker />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <BrandMark />
        <Button asChild variant="warm" size="sm">
          <Link to="/auth">Masuk</Link>
        </Button>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-6 lg:grid-cols-[1.05fr_1fr] lg:pt-14">
        <section className="animate-rise text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 font-mono text-xs text-primary">
            <span className="size-1.5 rounded-full bg-success" /> Bahasa Indonesia · Suara · Real-time
          </span>
          <h1 className="mt-5 text-5xl font-bold leading-[1.05] md:text-6xl">
            Teman ngobrol AI
            <br />
            yang <span className="text-gradient-warm">punya wajah.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-md text-lg text-muted-foreground lg:mx-0">
            Asisten One siap jawab pertanyaan apa pun dengan suara yang natural. Wajahnya? Kamu yang tentukan.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Button asChild variant="hero" size="xl">
              <Link to="/chat">
                <MessageCircleHeart /> Mulai ngobrol
              </Link>
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3 text-left">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-2xl border border-border bg-surface/70 p-4">
                <Icon className="size-5 text-primary" />
                <p className="mt-2 font-display font-semibold">{title}</p>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="relative flex flex-col items-center">
          <div className="absolute inset-0 bg-stage" />
          <AssistantFace
            appearance={{ type: "character", characterId: CHARACTERS[charIndex]?.id ?? "robo" }}
            state={demo.state}
            demo
            className="w-[min(78vw,420px)] animate-float"
          />
          <div key={step} className="relative -mt-4 max-w-sm animate-rise rounded-2xl border border-border glass px-5 py-3 text-center shadow-card">
            <p className="font-mono text-[11px] uppercase tracking-widest text-primary">
              {demo.state === "speaking" ? "Berbicara" : demo.state === "listening" ? "Mendengarkan" : "Berpikir"}
            </p>
            <p className="mt-1">{demo.text}</p>
          </div>
          <div className="relative mt-6 flex gap-2">
            {CHARACTERS.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCharIndex(i)}
                className={`size-14 rounded-2xl border bg-surface-raised p-1 transition-all hover:scale-105 ${i === charIndex ? "border-primary shadow-glow" : "border-border"}`}
                aria-label={`Lihat karakter ${c.name}`}
              >
                <AssistantFace appearance={{ type: "character", characterId: c.id }} halo={false} className="size-full" />
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
