import { useEffect, useRef, type MutableRefObject } from "react";

import { getCharacter, type Character } from "@/lib/characters";
import { cn } from "@/lib/utils";

export type FaceState = "idle" | "listening" | "thinking" | "speaking";

export type Appearance = {
  type: "character" | "photo";
  characterId: string;
  photoUrl?: string | null;
};

type Props = {
  appearance: Appearance;
  state?: FaceState;
  levelRef?: MutableRefObject<number>;
  className?: string;
  /** Show the glowing halo and state rings around the face. */
  halo?: boolean;
  /** Pretend to speak with a synthetic level (for demos and previews). */
  demo?: boolean;
};

const EYES: Record<Character["id"], { l: [number, number]; r: [number, number]; rx: number; ry: number; mouth: [number, number]; w: number }> = {
  robo: { l: [76, 102], r: [124, 102], rx: 10, ry: 13, mouth: [100, 150], w: 20 },
  miko: { l: [70, 104], r: [130, 104], rx: 10, ry: 12, mouth: [100, 146], w: 14 },
  kuma: { l: [72, 104], r: [128, 104], rx: 8, ry: 9, mouth: [100, 151], w: 14 },
  zizi: { l: [70, 102], r: [130, 102], rx: 17, ry: 21, mouth: [100, 146], w: 14 },
};

function Head({ c }: { c: Character }) {
  switch (c.id) {
    case "robo":
      return (
        <>
          <line x1="100" y1="34" x2="100" y2="18" stroke={c.headShade} strokeWidth="5" strokeLinecap="round" />
          <circle cx="100" cy="14" r="8" fill={c.eyeGlow} />
          <rect x="14" y="92" width="18" height="40" rx="9" fill={c.headShade} />
          <rect x="168" y="92" width="18" height="40" rx="9" fill={c.headShade} />
          <circle cx="100" cy="110" r="76" fill={c.head} />
          <ellipse cx="100" cy="124" rx="60" ry="54" fill={c.face} />
          <ellipse cx="78" cy="62" rx="22" ry="10" fill="white" opacity="0.18" transform="rotate(-20 78 62)" />
        </>
      );
    case "miko":
      return (
        <>
          <path d="M34 78 L50 16 L92 50 Z" fill={c.head} />
          <path d="M166 78 L150 16 L108 50 Z" fill={c.head} />
          <path d="M46 64 L54 32 L76 52 Z" fill={c.cheek} />
          <path d="M154 64 L146 32 L124 52 Z" fill={c.cheek} />
          <ellipse cx="100" cy="114" rx="80" ry="70" fill={c.head} />
          <path d="M100 48 L92 70 M100 48 L108 70 M100 48 L100 72" stroke={c.headShade} strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="100" cy="140" rx="42" ry="30" fill={c.face} />
          <ellipse cx="100" cy="130" rx="7" ry="5" fill={c.accent} />
          <g stroke={c.eye} strokeWidth="2" strokeLinecap="round" opacity="0.55">
            <line x1="30" y1="132" x2="60" y2="136" />
            <line x1="30" y1="146" x2="60" y2="144" />
            <line x1="170" y1="132" x2="140" y2="136" />
            <line x1="170" y1="146" x2="140" y2="144" />
          </g>
        </>
      );
    case "kuma":
      return (
        <>
          <circle cx="44" cy="50" r="24" fill={c.head} />
          <circle cx="156" cy="50" r="24" fill={c.head} />
          <circle cx="44" cy="50" r="12" fill={c.face} />
          <circle cx="156" cy="50" r="12" fill={c.face} />
          <circle cx="100" cy="112" r="76" fill={c.head} />
          <ellipse cx="100" cy="142" rx="38" ry="28" fill={c.face} />
          <ellipse cx="100" cy="130" rx="11" ry="7" fill={c.accent} />
        </>
      );
    case "zizi":
      return (
        <>
          <line x1="76" y1="40" x2="60" y2="16" stroke={c.headShade} strokeWidth="5" strokeLinecap="round" />
          <line x1="124" y1="40" x2="140" y2="16" stroke={c.headShade} strokeWidth="5" strokeLinecap="round" />
          <circle cx="58" cy="14" r="8" fill={c.accent} />
          <circle cx="142" cy="14" r="8" fill={c.accent} />
          <ellipse cx="100" cy="110" rx="78" ry="80" fill={c.head} />
          <ellipse cx="100" cy="126" rx="60" ry="56" fill={c.face} opacity="0.55" />
          <ellipse cx="74" cy="56" rx="20" ry="9" fill="white" opacity="0.22" transform="rotate(-22 74 56)" />
        </>
      );
  }
}

export function AssistantFace({ appearance, state = "idle", levelRef, className, halo = true, demo = false }: Props) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const demoRef = useRef(demo);
  demoRef.current = demo;

  const headRef = useRef<SVGGElement>(null);
  const eyeL = useRef<SVGEllipseElement>(null);
  const eyeR = useRef<SVGEllipseElement>(null);
  const hiL = useRef<SVGCircleElement>(null);
  const hiR = useRef<SVGCircleElement>(null);
  const mouth = useRef<SVGPathElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);

  const character = getCharacter(appearance.characterId);
  const geo = EYES[character.id];
  const isPhoto = appearance.type === "photo" && !!appearance.photoUrl;

  useEffect(() => {
    let frame = 0;
    let level = 0;
    let nextBlink = performance.now() + 2000 + Math.random() * 2500;
    let blinkStart = -1;
    let lookX = 0;
    let lookY = 0;
    let wanderAt = 0;
    let wanderX = 0;
    let wanderY = 0;

    const tick = (now: number) => {
      const s = stateRef.current;
      const t = now / 1000;
      let target = levelRef?.current ?? 0;
      if (s === "speaking" && (demoRef.current || target < 0.02) && !levelRef?.current) {
        target = 0.35 + 0.3 * Math.sin(t * 13) * Math.sin(t * 5.3) + 0.15 * Math.sin(t * 21);
      }
      if (s !== "speaking" && s !== "listening") target = 0;
      level += (Math.max(0, Math.min(1, target)) - level) * 0.35;

      // Blink
      if (blinkStart < 0 && now > nextBlink) blinkStart = now;
      let blink = 1;
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / 150;
        blink = p < 0.5 ? 1 - p * 2 : p < 1 ? (p - 0.5) * 2 : 1;
        if (p >= 1) {
          blinkStart = -1;
          nextBlink = now + 2200 + Math.random() * 3200;
        }
      }

      // Gaze
      if (now > wanderAt) {
        wanderAt = now + 1200 + Math.random() * 2200;
        wanderX = (Math.random() - 0.5) * 4;
        wanderY = (Math.random() - 0.5) * 3;
      }
      const gx = s === "thinking" ? 3.5 : s === "listening" ? 0 : wanderX;
      const gy = s === "thinking" ? -4 : s === "listening" ? -1 : wanderY;
      lookX += (gx - lookX) * 0.08;
      lookY += (gy - lookY) * 0.08;

      const eyeScale = (s === "listening" ? 1.12 : s === "thinking" ? 0.82 : 1) * blink;
      const bob = Math.sin(t * (s === "speaking" ? 3.2 : 1.6)) * (s === "speaking" ? 2.2 : 3);
      const tilt = s === "thinking" ? 5 + Math.sin(t * 1.2) * 1.5 : s === "listening" ? -3 : Math.sin(t * 0.7) * 1.5;
      const scale = 1 + level * 0.035;

      if (headRef.current) {
        headRef.current.setAttribute(
          "transform",
          `translate(100 ${110 + bob}) rotate(${tilt}) scale(${scale}) translate(-100 -110)`,
        );
      }
      for (const [eye, hi, base] of [
        [eyeL.current, hiL.current, geo.l],
        [eyeR.current, hiR.current, geo.r],
      ] as const) {
        if (eye) {
          eye.setAttribute("cx", String(base[0] + lookX));
          eye.setAttribute("cy", String(base[1] + lookY));
          eye.setAttribute("ry", String(Math.max(0.8, geo.ry * eyeScale)));
          eye.setAttribute("rx", String(geo.rx * (s === "listening" ? 1.08 : 1)));
        }
        if (hi) {
          hi.setAttribute("cx", String(base[0] + lookX + geo.rx * 0.35));
          hi.setAttribute("cy", String(base[1] + lookY - geo.ry * 0.35 * eyeScale));
          hi.setAttribute("opacity", blink < 0.4 ? "0" : "0.95");
        }
      }
      if (mouth.current) {
        const [cx, cy] = geo.mouth;
        const thinking = s === "thinking";
        const w = thinking ? geo.w * 0.45 : geo.w * (1 + level * 0.15);
        const curve = thinking ? 0 : s === "listening" ? 5 : 7 * (1 - level * 0.6);
        const open = thinking ? 5 : level * 18;
        mouth.current.setAttribute(
          "d",
          `M ${cx - w} ${cy} Q ${cx} ${cy + curve} ${cx + w} ${cy} Q ${cx} ${cy + curve + open * 2} ${cx - w} ${cy} Z`,
        );
      }
      if (photoRef.current) {
        const rot = s === "thinking" ? 3 : Math.sin(t * 0.8) * 1.2;
        photoRef.current.style.transform = `translateY(${bob}px) rotate(${rot}deg) scale(${1 + level * 0.05})`;
      }
      if (haloRef.current) {
        haloRef.current.style.transform = `scale(${1 + level * 0.25})`;
        haloRef.current.style.opacity = String(0.45 + level * 0.55);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [geo, levelRef]);

  return (
    <div className={cn("relative aspect-square select-none", className)}>
      {halo && (
        <>
          <div
            ref={haloRef}
            className={cn(
              "pointer-events-none absolute inset-[8%] rounded-full blur-3xl transition-colors duration-500",
              state === "listening" ? "bg-accent/40" : state === "thinking" ? "bg-coral/30" : "bg-primary/35",
            )}
          />
          {state === "listening" && (
            <div className="pointer-events-none absolute inset-[10%] rounded-full border-2 border-accent/60 animate-pulse-ring" />
          )}
          {state === "speaking" && (
            <div className="pointer-events-none absolute inset-[10%] rounded-full border-2 border-primary/60 animate-pulse-ring" />
          )}
          {state === "thinking" && (
            <div className="pointer-events-none absolute inset-[6%] rounded-full border-2 border-dashed border-coral/50 animate-spin-slow" />
          )}
        </>
      )}

      {isPhoto ? (
        <div className="absolute inset-[12%]">
          <div
            ref={photoRef}
            className={cn(
              "size-full overflow-hidden rounded-full border-4 shadow-card transition-colors duration-500",
              state === "listening" ? "border-accent" : state === "thinking" ? "border-coral" : "border-primary",
            )}
          >
            <img src={appearance.photoUrl ?? undefined} alt="Wajah asisten" className="size-full object-cover" draggable={false} />
          </div>
        </div>
      ) : (
        <svg viewBox="0 0 200 200" className="relative size-full drop-shadow-2xl" role="img" aria-label={`Wajah ${character.name}`}>
          <g ref={headRef}>
            <Head c={character} />
            <ellipse cx={geo.l[0] - 14} cy={geo.l[1] + 26} rx="12" ry="7" fill={character.cheek} />
            <ellipse cx={geo.r[0] + 14} cy={geo.r[1] + 26} rx="12" ry="7" fill={character.cheek} />
            {character.id === "robo" && (
              <>
                <ellipse cx={geo.l[0]} cy={geo.l[1]} rx="17" ry="20" fill={character.eyeGlow} opacity="0.35" />
                <ellipse cx={geo.r[0]} cy={geo.r[1]} rx="17" ry="20" fill={character.eyeGlow} opacity="0.35" />
              </>
            )}
            <ellipse ref={eyeL} cx={geo.l[0]} cy={geo.l[1]} rx={geo.rx} ry={geo.ry} fill={character.eye} />
            <ellipse ref={eyeR} cx={geo.r[0]} cy={geo.r[1]} rx={geo.rx} ry={geo.ry} fill={character.eye} />
            <circle ref={hiL} cx={geo.l[0] + 3} cy={geo.l[1] - 4} r={geo.rx * 0.38} fill={character.eyeGlow} />
            <circle ref={hiR} cx={geo.r[0] + 3} cy={geo.r[1] - 4} r={geo.rx * 0.38} fill={character.eyeGlow} />
            {character.id === "robo" && <circle cx="100" cy="126" r="10" fill={character.accent} />}
            <path
              ref={mouth}
              d={`M ${geo.mouth[0] - geo.w} ${geo.mouth[1]} Q ${geo.mouth[0]} ${geo.mouth[1] + 7} ${geo.mouth[0] + geo.w} ${geo.mouth[1]} Z`}
              fill={character.mouth}
              stroke={character.mouth}
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        </svg>
      )}
    </div>
  );
}

export function VoiceBars({ levelRef, active, className }: { levelRef?: MutableRefObject<number>; active: boolean; className?: string }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    let frame = 0;
    const weights = [0.5, 0.8, 1, 0.8, 0.5];
    const tick = (now: number) => {
      const lvl = active ? Math.max(levelRef?.current ?? 0, 0.08) : 0.05;
      bars.current.forEach((bar, i) => {
        if (!bar) return;
        const wobble = 0.6 + 0.4 * Math.sin(now / 120 + i * 1.3);
        bar.style.transform = `scaleY(${Math.max(0.12, Math.min(1, lvl * (weights[i] ?? 1) * wobble * 1.8))})`;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, levelRef]);
  return (
    <div className={cn("flex h-6 items-center gap-1", className)} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className="h-full w-1 origin-center rounded-full bg-primary transition-transform duration-75"
        />
      ))}
    </div>
  );
}
