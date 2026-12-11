import { useId, type ReactNode } from "react";
import { hashSeed } from "./seed";

/**
 * Small animal characters for the family photo, chat and challenge list.
 * The animal is picked deterministically from the player id, so everyone
 * keeps "their" animal on every phone. The sweater is the family color;
 * its cut shows the age group (hoodie, Christmas sweater, cardigan + shirt).
 */

const INK = "#2a1d16";

type Face = { head: string; back: ReactNode; front: ReactNode; eyes?: "dots" | "owl" | "panda"; cheeks?: boolean };

const eyesDots = (
  <g>
    <circle cx="24.5" cy="29.5" r="2.2" fill={INK} />
    <circle cx="35.5" cy="29.5" r="2.2" fill={INK} />
    <circle cx="25.2" cy="28.7" r="0.7" fill="#fff" />
    <circle cx="36.2" cy="28.7" r="0.7" fill="#fff" />
  </g>
);

const smile = <path d="M27.6 38.6 Q30 40.6 32.4 38.6" stroke={INK} strokeWidth="1.2" fill="none" strokeLinecap="round" />;

const ANIMALS: Record<string, Face> = {
  fox: {
    head: "#e2772f",
    back: (
      <g>
        <path d="M15 22 L13 5 L26 15 Z" fill="#e2772f" />
        <path d="M45 22 L47 5 L34 15 Z" fill="#e2772f" />
        <path d="M16.5 19 L15.5 9 L23 15 Z" fill="#7a3413" />
        <path d="M43.5 19 L44.5 9 L37 15 Z" fill="#7a3413" />
      </g>
    ),
    front: (
      <g>
        <path d="M14.5 31 Q20 44 30 44 Q40 44 45.5 31 Q38 36 30 34.5 Q22 36 14.5 31 Z" fill="#fff4e6" />
        <ellipse cx="30" cy="35" rx="2.6" ry="1.9" fill={INK} />
      </g>
    ),
  },
  bear: {
    head: "#8a5a3b",
    back: (
      <g>
        <circle cx="16.5" cy="17" r="6" fill="#8a5a3b" />
        <circle cx="43.5" cy="17" r="6" fill="#8a5a3b" />
        <circle cx="16.5" cy="17" r="3" fill="#c49a72" />
        <circle cx="43.5" cy="17" r="3" fill="#c49a72" />
      </g>
    ),
    front: (
      <g>
        <ellipse cx="30" cy="37" rx="8" ry="6" fill="#d9b48f" />
        <ellipse cx="30" cy="34.5" rx="3" ry="2.2" fill={INK} />
        {smile}
      </g>
    ),
  },
  rabbit: {
    head: "#ebe6dd",
    back: (
      <g>
        <ellipse cx="23" cy="8" rx="4.6" ry="12" fill="#ebe6dd" transform="rotate(-8 23 8)" />
        <ellipse cx="37" cy="8" rx="4.6" ry="12" fill="#ebe6dd" transform="rotate(8 37 8)" />
        <ellipse cx="23" cy="9" rx="2.2" ry="8" fill="#f2b8c6" transform="rotate(-8 23 9)" />
        <ellipse cx="37" cy="9" rx="2.2" ry="8" fill="#f2b8c6" transform="rotate(8 37 9)" />
      </g>
    ),
    front: (
      <g>
        <circle cx="27.5" cy="37.5" r="3.4" fill="#fff" />
        <circle cx="32.5" cy="37.5" r="3.4" fill="#fff" />
        <path d="M28.3 34 H31.7 L30 36 Z" fill="#e98aa0" />
      </g>
    ),
    cheeks: true,
  },
  cat: {
    head: "#8f8f98",
    back: (
      <g>
        <path d="M15 24 L15 7 L27 16 Z" fill="#8f8f98" />
        <path d="M45 24 L45 7 L33 16 Z" fill="#8f8f98" />
        <path d="M17 20 L17 11 L23.5 16 Z" fill="#f2b8c6" />
        <path d="M43 20 L43 11 L36.5 16 Z" fill="#f2b8c6" />
      </g>
    ),
    front: (
      <g>
        <path d="M26 17 L27 22 M30 16 V21.5 M34 17 L33 22" stroke="#6b6b74" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M28.4 34 H31.6 L30 35.8 Z" fill="#e98aa0" />
        <path d="M30 35.8 V37 M30 37 Q28 39 26.6 38 M30 37 Q32 39 33.4 38" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
        <path d="M14 34 L22 35 M14 38 L22 37 M46 34 L38 35 M46 38 L38 37" stroke="#f6f1e4" strokeWidth="0.8" strokeLinecap="round" />
      </g>
    ),
    cheeks: true,
  },
  owl: {
    head: "#8c6a48",
    back: (
      <g>
        <path d="M16 20 L14 8 L24 15 Z" fill="#8c6a48" />
        <path d="M44 20 L46 8 L36 15 Z" fill="#8c6a48" />
      </g>
    ),
    front: (
      <g>
        <path d="M17 36 Q30 48 43 36 Q30 41 17 36 Z" fill="#c9a77f" />
        <path d="M28 33 L32 33 L30 37.5 Z" fill="#e89b2e" />
      </g>
    ),
    eyes: "owl",
  },
  penguin: {
    head: "#2c3038",
    back: null,
    front: (
      <g>
        <circle cx="24.5" cy="32" r="8.5" fill="#f7f5f0" />
        <circle cx="35.5" cy="32" r="8.5" fill="#f7f5f0" />
        <path d="M27 35.5 L33 35.5 L30 39.5 Z" fill="#f2a03d" />
      </g>
    ),
    cheeks: true,
  },
  reindeer: {
    head: "#a9744a",
    back: (
      <g stroke="#6b4a2b" strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M21 16 L15 4 M17.5 9 L11 8 M16 6 L17 1" />
        <path d="M39 16 L45 4 M42.5 9 L49 8 M44 6 L43 1" />
        <ellipse cx="13" cy="22" rx="5" ry="2.6" fill="#a9744a" stroke="none" transform="rotate(-20 13 22)" />
        <ellipse cx="47" cy="22" rx="5" ry="2.6" fill="#a9744a" stroke="none" transform="rotate(20 47 22)" />
      </g>
    ),
    front: (
      <g>
        <ellipse cx="30" cy="38" rx="8.5" ry="6.2" fill="#e6c9a6" />
        <circle cx="30" cy="35" r="3.4" fill="#d7263d" />
        <circle cx="29" cy="34" r="0.9" fill="#fff" opacity="0.7" />
      </g>
    ),
  },
  mouse: {
    head: "#c3bdb3",
    back: (
      <g>
        <circle cx="14.5" cy="17" r="8.5" fill="#c3bdb3" />
        <circle cx="45.5" cy="17" r="8.5" fill="#c3bdb3" />
        <circle cx="14.5" cy="17" r="5.2" fill="#f0b9c4" />
        <circle cx="45.5" cy="17" r="5.2" fill="#f0b9c4" />
      </g>
    ),
    front: (
      <g>
        <circle cx="30" cy="35" r="2" fill="#e98aa0" />
        {smile}
        <path d="M15 34 L23 35 M15 37.5 L23 36.5 M45 34 L37 35 M45 37.5 L37 36.5" stroke="#7d776e" strokeWidth="0.8" strokeLinecap="round" />
      </g>
    ),
  },
  panda: {
    head: "#f7f5f0",
    back: (
      <g>
        <circle cx="16.5" cy="16.5" r="6" fill="#222" />
        <circle cx="43.5" cy="16.5" r="6" fill="#222" />
      </g>
    ),
    front: (
      <g>
        <ellipse cx="30" cy="35" rx="2.8" ry="2" fill="#222" />
        {smile}
      </g>
    ),
    eyes: "panda",
  },
};

const KINDS = Object.keys(ANIMALS);
const animalFor = (seed: string) => KINDS[hashSeed(seed) % KINDS.length];

function Eyes({ kind }: { kind: Face["eyes"] }) {
  if (kind === "owl") {
    return (
      <g>
        <circle cx="23.5" cy="28.5" r="6" fill="#fff8ea" />
        <circle cx="36.5" cy="28.5" r="6" fill="#fff8ea" />
        <circle cx="24" cy="29" r="3" fill={INK} />
        <circle cx="36" cy="29" r="3" fill={INK} />
        <circle cx="25" cy="28" r="0.9" fill="#fff" />
        <circle cx="37" cy="28" r="0.9" fill="#fff" />
      </g>
    );
  }
  if (kind === "panda") {
    return (
      <g>
        <ellipse cx="23.5" cy="30" rx="4.4" ry="5.6" fill="#222" transform="rotate(25 23.5 30)" />
        <ellipse cx="36.5" cy="30" rx="4.4" ry="5.6" fill="#222" transform="rotate(-25 36.5 30)" />
        <circle cx="24" cy="29.5" r="1.6" fill="#fff" />
        <circle cx="36" cy="29.5" r="1.6" fill="#fff" />
      </g>
    );
  }
  return eyesDots;
}

/** Darker shade of a hex color for knit stripes. */
function shade(hex: string, amount = 0.22): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c * (1 - amount));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

export type AgeGroup = "u30" | "30-49" | "50plus";

const BODY = "M10 78 C10 58 17 48 30 48 C43 48 50 58 50 78 Z";
const CREAM = "#f6f1e4";

/**
 * Body in the family color, dressed by age group so players can tell the
 * generations apart: u30 a hoodie (hood around the head), 30–49 a Christmas
 * sweater (zigzag band), 50+ a cardigan over a shirt. Drawn before the head.
 */
function Torso({ sweater, age }: { sweater: string; age?: AgeGroup | null }) {
  return (
    <g>
      {age === "u30" && (
        <g>
          <ellipse cx="30" cy="40" rx="21.5" ry="15" fill={shade(sweater, 0.1)} />
          <ellipse cx="30" cy="40.5" rx="18" ry="12" fill={shade(sweater, 0.38)} />
        </g>
      )}
      <path d={BODY} fill={sweater} />
      {age === "50plus" ? (
        <g>
          {/* cardigan opening and buttons */}
          <path d="M30 57 V78" stroke={shade(sweater, 0.35)} strokeWidth="1" />
          {[61, 66.5, 72].map((y) => (
            <circle key={y} cx="31.6" cy={y} r="1.15" fill={CREAM} />
          ))}
        </g>
      ) : (
        <path d="M12.5 66 H47.5 V70 H12.6 Z" fill={shade(sweater)} opacity="0.55" />
      )}
      {age === "u30" && <path d="M20 68 H40 L38 75 H22 Z" fill={shade(sweater, 0.18)} />}
      {age === "30-49" && (
        <path
          d="M15.5 56.5 L18 54 L20.5 56.5 L23 54 L25.5 56.5 L28 54 L30.5 56.5 L33 54 L35.5 56.5 L38 54 L40.5 56.5 L43 54 L45 56"
          stroke={CREAM}
          strokeWidth="1.4"
          fill="none"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}

/** Neckline by age group, drawn over the neck (after a cutout head, which fades out there). */
function Neckline({ sweater, age }: { sweater: string; age?: AgeGroup | null }) {
  if (age === "50plus") {
    return (
      <g>
        <path d="M22 48.4 L30 59.5 L38 48.4 Z" fill="#fbfaf6" />
        <path d="M21.6 47.8 L30 52.6 L25.4 57.6 Z" fill="#ffffff" stroke="#bdb5a3" strokeWidth="0.6" strokeLinejoin="round" />
        <path d="M38.4 47.8 L30 52.6 L34.6 57.6 Z" fill="#ffffff" stroke="#bdb5a3" strokeWidth="0.6" strokeLinejoin="round" />
        <path d="M22 48.4 L30 59.5 L38 48.4" stroke={shade(sweater, 0.3)} strokeWidth="1.6" fill="none" strokeLinejoin="round" />
      </g>
    );
  }
  if (age === "u30") {
    return (
      <g>
        <path d="M21.5 49.2 Q30 55.5 38.5 49.2" stroke={shade(sweater, 0.38)} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M27 52.5 V58.5 M33 52.5 V58.5" stroke={CREAM} strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="27" cy="59" r="1" fill={CREAM} />
        <circle cx="33" cy="59" r="1" fill={CREAM} />
      </g>
    );
  }
  return <path d="M22 49.5 Q30 55 38 49.5" stroke={shade(sweater, 0.35)} strokeWidth="2.6" fill="none" strokeLinecap="round" />;
}

export function SantaHat() {
  return (
    <g>
      <path d="M13 21 C15 9 27 1 40 3 C46 4 50 9 51 14 L45.5 12.5 C44 16 46 19 47 21 Z" fill="#c8102e" />
      <rect x="11" y="17.5" width="38" height="7" rx="3.5" fill="#f6f1e4" />
      <circle cx="51" cy="14" r="4" fill="#f6f1e4" />
    </g>
  );
}

/**
 * Full character: animal head on a sweater body. `bust` crops to head and
 * shoulders (chat, lists). Size is the rendered width in px. With a
 * `photoUrl` (FR-57) the head is the player's photo instead of the animal: a
 * free-standing head for cutouts (URL ends in `#cutout`, FR-57a), else round.
 */
export function Animal(props: {
  seed: string;
  sweater: string;
  size?: number;
  hat?: boolean;
  bust?: boolean;
  className?: string;
  title?: string;
  photoUrl?: string | null;
  /** Clothes by age group; without one, the plain sweater. */
  age?: AgeGroup | null;
}) {
  const { seed, sweater, size = 56, hat = false, bust = false, photoUrl, age } = props;
  const clipId = useId();
  const face = ANIMALS[animalFor(seed)];
  const tilt = photoUrl ? 0 : (hashSeed(seed + "t") % 11) - 5; // −5° … +5°
  const viewBox = bust ? "4 -4 52 62" : "0 -4 60 82";
  const height = bust ? (size * 62) / 52 : (size * 82) / 60;

  if (photoUrl?.endsWith("#cutout")) {
    // FR-57a: transparent head cutout. The face centre sits where the animal's
    // head is (30, 31) and is about as wide (see faceCutout.ts: face = side / 1.8,
    // centre at 66 % height); the collar covers the faded neck.
    return (
      <svg
        viewBox={viewBox}
        width={size}
        height={height}
        className={props.className}
        role={props.title ? "img" : undefined}
        aria-label={props.title}
        aria-hidden={props.title ? undefined : true}
      >
        <Torso sweater={sweater} age={age} />
        <image href={photoUrl} x="4" y="-3.3" width="52" height="52" />
        <Neckline sweater={sweater} age={age} />
        {hat && (
          <g transform="translate(0 -5)">
            <SantaHat />
          </g>
        )}
      </svg>
    );
  }

  if (photoUrl) {
    return (
      <svg
        viewBox={viewBox}
        width={size}
        height={height}
        className={props.className}
        role={props.title ? "img" : undefined}
        aria-label={props.title}
        aria-hidden={props.title ? undefined : true}
      >
        <Torso sweater={sweater} age={age} />
        <defs>
          <clipPath id={clipId}>
            <circle cx="30" cy="30.5" r="17.5" />
          </clipPath>
        </defs>
        <circle cx="30" cy="30.5" r="18.6" fill="#f6f1e4" />
        <image href={photoUrl} x="12.5" y="13" width="35" height="35" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
        {/* In front of the round frame, so the shirt collar (50+) stays visible. */}
        <Neckline sweater={sweater} age={age} />
        {hat && <SantaHat />}
      </svg>
    );
  }

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={height}
      className={props.className}
      role={props.title ? "img" : undefined}
      aria-label={props.title}
      aria-hidden={props.title ? undefined : true}
    >
      {/* Body in the family color, dressed by age group */}
      <Torso sweater={sweater} age={age} />
      <Neckline sweater={sweater} age={age} />
      <g transform={`rotate(${tilt} 30 32)`}>
        {face.back}
        <circle cx="30" cy="31" r="16" fill={face.head} />
        <Eyes kind={face.eyes} />
        {face.cheeks && (
          <g fill="#ff8fa3" opacity="0.35">
            <circle cx="19.5" cy="35.5" r="2.6" />
            <circle cx="40.5" cy="35.5" r="2.6" />
          </g>
        )}
        {face.front}
        {hat && <SantaHat />}
      </g>
    </svg>
  );
}
