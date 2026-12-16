// Built-in illustrated characters. Colors are illustration data (SVG fills), not UI theme tokens.
export type CharacterId = "robo" | "miko" | "kuma" | "zizi";

export type Character = {
  id: CharacterId;
  name: string;
  tagline: string;
  head: string;
  headShade: string;
  face: string;
  eye: string;
  eyeGlow: string;
  mouth: string;
  cheek: string;
  accent: string;
};

export const CHARACTERS: Character[] = [
  {
    id: "robo",
    name: "Robo",
    tagline: "Robot biru yang setia",
    head: "oklch(0.62 0.17 245)",
    headShade: "oklch(0.5 0.17 250)",
    face: "oklch(0.97 0.01 240)",
    eye: "oklch(0.2 0.04 250)",
    eyeGlow: "oklch(0.88 0.14 195)",
    mouth: "oklch(0.35 0.12 20)",
    cheek: "oklch(0.75 0.15 20 / 0.45)",
    accent: "oklch(0.66 0.22 25)",
  },
  {
    id: "miko",
    name: "Miko",
    tagline: "Kucing oren yang ceria",
    head: "oklch(0.76 0.15 60)",
    headShade: "oklch(0.66 0.16 50)",
    face: "oklch(0.97 0.02 85)",
    eye: "oklch(0.22 0.03 60)",
    eyeGlow: "oklch(0.9 0.12 120)",
    mouth: "oklch(0.4 0.12 20)",
    cheek: "oklch(0.78 0.14 15 / 0.5)",
    accent: "oklch(0.72 0.17 10)",
  },
  {
    id: "kuma",
    name: "Kuma",
    tagline: "Beruang kalem & bijak",
    head: "oklch(0.55 0.08 55)",
    headShade: "oklch(0.45 0.08 50)",
    face: "oklch(0.85 0.05 75)",
    eye: "oklch(0.2 0.02 50)",
    eyeGlow: "oklch(0.95 0.02 80)",
    mouth: "oklch(0.32 0.06 30)",
    cheek: "oklch(0.72 0.12 20 / 0.45)",
    accent: "oklch(0.3 0.04 40)",
  },
  {
    id: "zizi",
    name: "Zizi",
    tagline: "Alien kecil yang penasaran",
    head: "oklch(0.8 0.17 150)",
    headShade: "oklch(0.68 0.17 155)",
    face: "oklch(0.88 0.13 150)",
    eye: "oklch(0.18 0.03 260)",
    eyeGlow: "oklch(0.95 0.02 200)",
    mouth: "oklch(0.3 0.08 160)",
    cheek: "oklch(0.75 0.14 10 / 0.4)",
    accent: "oklch(0.85 0.15 80)",
  },
];

export function getCharacter(id: string | null | undefined): Character {
  return CHARACTERS.find((c) => c.id === id) ?? (CHARACTERS[0] as Character);
}
