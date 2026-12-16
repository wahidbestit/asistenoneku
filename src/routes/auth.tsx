import "@lovable.dev/cloud-auth-js/styles.css";

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AssistantFace } from "@/components/avatar/AssistantFace";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { enableGuestMode, isGuestMode } from "@/lib/auth-local";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Masuk — Asisten One" },
      { name: "description", content: "Masuk atau daftar untuk mulai ngobrol dengan Asisten One." },
      { property: "og:title", content: "Masuk — Asisten One" },
      { property: "og:description", content: "Masuk atau daftar untuk mulai ngobrol dengan Asisten One." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const GOOGLE_G = (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
  </svg>
);

function AuthPage() {
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    if (isGuestMode()) {
      void navigate({ to: "/chat", replace: true });
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/chat", replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) void navigate({ to: "/chat", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  function masukSebagaiTamu() {
    enableGuestMode();
    toast.success("Masuk dalam Mode Tamu!", {
      description: "Kamu bisa langsung menggunakan Asisten One dengan Gemini API Key atau LLM Lokal di PC.",
    });
    void navigate({ to: "/chat", replace: true });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/chat" },
        });
        if (error) throw error;
        if (!data.session) setSentTo(email);
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      if (msg.includes("Invalid login") || msg.includes("invalid_credentials")) {
        msg = "Email atau kata sandi tidak cocok. Jika baru mendaftar, pastikan sudah klik link verifikasi di email atau pastikan email sudah terdaftar.";
      } else if (msg.includes("Email not confirmed")) {
        msg = "Email ini belum diverifikasi. Silakan buka kotak masuk email kamu dan klik tautan konfirmasinya ya 📬";
      } else if (msg.includes("weak_password") || msg.includes("easy to guess") || msg.includes("pwned")) {
        msg = "Kata sandi terlalu mudah ditebak. Gunakan kata sandi yang lebih unik (kombinasi huruf besar, angka, atau simbol).";
      } else if (msg.includes("not allowed") || msg.includes("cannot receive email")) {
        msg = "Gunakan domain email asli yang aktif (misal: @gmail.com, @yahoo.com).";
      }
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: "google" | "lovable") {
    const isLocal = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    if (isLocal) {
      toast.info(
        "Login Google OAuth hanya tersedia di cloud production. Di localhost, silakan masuk/daftar dengan Email & Kata Sandi di bawah ya! 🔑",
        { duration: 5000 },
      );
      return;
    }
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin + "/auth" });
    if (result.error) toast.error("Gagal masuk. Coba lagi ya.");
  }

  return (
    <div className="grid min-h-screen bg-background bg-dots lg:grid-cols-2">
      <div className="relative hidden flex-col items-center justify-center overflow-hidden border-r border-border bg-surface/50 lg:flex">
        <div className="absolute inset-0 bg-stage" />
        <AssistantFace appearance={{ type: "character", characterId: "miko" }} state="listening" className="w-[360px] animate-float" />
        <p className="relative mt-2 max-w-xs text-center font-display text-2xl">"Yuk masuk dulu, nanti kita ngobrol sepuasnya!"</p>
      </div>

      <div className="flex flex-col px-6 py-6">
        <Link to="/" className="self-start">
          <BrandMark />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {sentTo ? (
            <div className="animate-rise text-center">
              <h1 className="text-3xl font-bold">Cek email kamu 📬</h1>
              <p className="mt-3 text-muted-foreground">
                Kami kirim tautan konfirmasi ke <span className="text-foreground">{sentTo}</span>. Klik tautannya, lalu kamu langsung bisa ngobrol.
              </p>
              <Button variant="ghost" className="mt-6" onClick={() => setSentTo(null)}>
                Kembali
              </Button>
            </div>
          ) : (
            <div className="animate-rise">
              <h1 className="text-3xl font-bold">{mode === "signin" ? "Selamat datang lagi!" : "Buat akun baru"}</h1>
              <p className="mt-2 text-muted-foreground">Riwayat obrolan dan wajah asistenmu tersimpan di akun.</p>

              <div className="mt-8 grid gap-3">
                <button
                  type="button"
                  onClick={masukSebagaiTamu}
                  className="flex h-12 items-center justify-center gap-2 rounded-full border-2 border-primary bg-primary/15 px-4 text-sm font-bold text-primary transition hover:bg-primary/25 hover:scale-[1.02] active:scale-[0.98] shadow-md cursor-pointer"
                >
                  ⚡ Masuk sebagai Tamu (Mode Lokal / Tanpa Akun)
                </button>
                <button
                  type="button"
                  onClick={() => void social("google")}
                  className="flex h-11 items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] transition hover:brightness-125 cursor-pointer"
                >
                  {GOOGLE_G}
                  Lanjutkan dengan Google
                </button>
                <button type="button" className="lovable-auth-button" onClick={() => void social("lovable")}>
                  Lanjutkan dengan Lovable
                </button>
                {mounted && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && (
                  <p className="text-[11px] text-amber-500/90 text-center bg-amber-500/10 border border-amber-500/20 rounded-xl p-2 leading-relaxed">
                    💡 <strong>Mode Lokal (PC)</strong>: Kamu bisa langsung klik tombol <strong>"Masuk sebagai Tamu"</strong> di atas untuk mengakses semua fitur tanpa perlu registrasi atau login!
                  </p>
                )}
              </div>

              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> atau pakai email <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={submit} className="grid gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="kamu@email.com" className="h-11 rounded-xl" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="password">Kata sandi</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="h-11 pr-10 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" variant="hero" size="lg" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />}
                  {mode === "signin" ? "Masuk" : "Daftar"}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "signin" ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
                  {mode === "signin" ? "Daftar gratis" : "Masuk"}
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
