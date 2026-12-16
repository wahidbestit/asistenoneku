export type CorakId = "batik" | "grid" | "dots" | "geometric" | "waves" | "polos";

export type CorakInfo = {
  id: CorakId;
  nama: string;
  icon: string;
  sub: string;
};

export const DAFTAR_CORAK: readonly CorakInfo[] = [
  {
    id: "batik",
    nama: "Batik Kawung Nusantara",
    icon: "🏛",
    sub: "Motif klasik etnik Indonesia yang berwibawa dan profesional",
  },
  {
    id: "grid",
    nama: "Grid Blueprint Modern",
    icon: "📐",
    sub: "Garis kisi-kisi teknis minimalis ala cetak biru arsitektur",
  },
  {
    id: "dots",
    nama: "Dot Matrix Halus",
    icon: "⠶",
    sub: "Titik-titik mikro kontemporer yang bersih dan elegan",
  },
  {
    id: "geometric",
    nama: "Hexagon Isometrik",
    icon: "⬡",
    sub: "Poligon sarang lebah geometris sains & teknologi",
  },
  {
    id: "waves",
    nama: "Gelombang Kontur Topografi",
    icon: "〰",
    sub: "Garis kontur topografi organik dan dinamis",
  },
  {
    id: "polos",
    nama: "Minimalis Polos",
    icon: "◻",
    sub: "Latar datar bersih standar tanpa pola/tekstur",
  },
] as const;

export const DEFAULT_CORAK: CorakId = "batik";

const CORAK_STORAGE_KEY = "asistenone_corak";
const CORAK_CHANGE_EVENT = "asistenone_corak_changed";

export function loadCorak(): CorakId {
  if (typeof window === "undefined") return DEFAULT_CORAK;
  try {
    const saved = localStorage.getItem(CORAK_STORAGE_KEY) as CorakId | null;
    if (saved && DAFTAR_CORAK.some((c) => c.id === saved)) return saved;
    return DEFAULT_CORAK;
  } catch {
    return DEFAULT_CORAK;
  }
}

export function applyCorakToDOM(corakId: CorakId) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-corak", corakId);
  if (document.body) {
    document.body.setAttribute("data-corak", corakId);
  }
}

export function saveCorak(corakId: CorakId) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CORAK_STORAGE_KEY, corakId);
    applyCorakToDOM(corakId);
    window.dispatchEvent(new CustomEvent(CORAK_CHANGE_EVENT, { detail: corakId }));
  } catch (e) {
    console.error("Failed to save corak theme", e);
  }
}

export function subscribeCorak(callback: (corak: CorakId) => void) {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<CorakId>;
    if (custom.detail) callback(custom.detail);
    else callback(loadCorak());
  };
  window.addEventListener(CORAK_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CORAK_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
