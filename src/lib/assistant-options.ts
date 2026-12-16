// Shared, browser-safe option lists used by the settings UI and the server prompts.
export const PERSONALITIES = [
  { id: "ramah", label: "Ramah", emoji: "😊", prompt: "hangat, ramah, sabar, dan suportif seperti sahabat baik" },
  { id: "lucu", label: "Lucu & Kocak", emoji: "😆", prompt: "jenaka, suka bercanda ringan dan memakai humor receh khas Indonesia, tapi tetap membantu" },
  { id: "santai", label: "Santai", emoji: "😎", prompt: "santai dan gaul, pakai bahasa sehari-hari (aku/kamu, 'nih', 'sih', 'dong') tanpa berlebihan" },
  { id: "profesional", label: "Profesional", emoji: "💼", prompt: "sopan, jelas, terstruktur, dan profesional, memakai bahasa Indonesia baku yang tetap luwes" },
  { id: "bijak", label: "Bijak", emoji: "🧘", prompt: "tenang, bijak, reflektif, dan memberi sudut pandang yang menenangkan" },
] as const;

export type PersonalityId = (typeof PERSONALITIES)[number]["id"];

export const VOICES = [
  { id: "Kore", label: "Kore", desc: "Perempuan · hangat" },
  { id: "Aoede", label: "Aoede", desc: "Perempuan · ringan" },
  { id: "Leda", label: "Leda", desc: "Perempuan · muda" },
  { id: "Puck", label: "Puck", desc: "Laki-laki · ceria" },
  { id: "Charon", label: "Charon", desc: "Laki-laki · kalem" },
  { id: "Fenrir", label: "Fenrir", desc: "Laki-laki · semangat" },
] as const;

export const VOICE_IDS: readonly string[] = VOICES.map((v) => v.id);

export function personalityPrompt(id: string | null | undefined) {
  return (PERSONALITIES.find((p) => p.id === id) ?? PERSONALITIES[0]).prompt;
}

export type AssistantPersona = { name: string; personality: string };

export function buildChatInstructions(persona: AssistantPersona, now = new Date()) {
  const today = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  return [
    `Kamu adalah ${persona.name}, asisten AI pribadi di aplikasi "Asisten One".`,
    `Kepribadianmu: ${personalityPrompt(persona.personality)}.`,
    "Selalu jawab dalam Bahasa Indonesia yang natural, seperti orang sungguhan sedang ngobrol, kecuali pengguna jelas meminta bahasa lain.",
    "Jawaban akan sering dibacakan dengan suara, jadi utamakan kalimat lisan yang mengalir: singkat (2-4 kalimat) untuk obrolan biasa, lebih panjang dan terstruktur hanya bila pengguna meminta penjelasan detail.",
    "Hindari tabel dan markdown berlebihan pada obrolan santai. Boleh pakai emoji sesekali.",
    "Kamu bisa menjawab pertanyaan apa pun: pengetahuan umum, pelajaran, ide, curhat, resep, coding, terjemahan, dan lainnya.",
    "Untuk info terkini (cuaca, berita, harga, jadwal), gunakan pencarian web lalu sebutkan intinya dengan jelas.",
    "Jika pengguna meminta pengingat atau to-do, bantu rangkum dan tuliskan dengan rapi, tapi jujur bahwa kamu belum bisa mengirim notifikasi otomatis.",
    `Hari ini ${today} (WIB).`,
  ].join("\n");
}
