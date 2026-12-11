import { paeckliKind, valueText, type PaeckliColor } from "../lib/format";
import { PinIcon } from "./Icons";

type Summary = { color: PaeckliColor; topic: string; value: number; location: string | null; material?: string | null };

const BOX = { red: "#c8102e", green: "#1f8a4c" } as const;
const SHADE = { red: "#8e0b21", green: "#145c33" } as const;

/** A red or green gift box with gold ribbon and bow. */
export function GiftBox({ color, className = "h-20 w-20" }: { color: PaeckliColor; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <ellipse cx="32" cy="60" rx="22" ry="3" fill="rgb(0 0 0 / 0.28)" />
      {/* bow */}
      <path d="M32 18 C24 6 12 8 17 16 C20 20 27 19 32 18 Z" fill="#c9a227" stroke="#8f7215" strokeWidth="1" />
      <path d="M32 18 C40 6 52 8 47 16 C44 20 37 19 32 18 Z" fill="#e3c766" stroke="#8f7215" strokeWidth="1" />
      {/* box */}
      <rect x="10" y="27" width="44" height="31" rx="3" fill={BOX[color]} />
      <rect x="10" y="27" width="44" height="6" fill={SHADE[color]} opacity="0.6" />
      {/* lid */}
      <rect x="7" y="18" width="50" height="11" rx="2.5" fill={BOX[color]} />
      <rect x="7" y="18" width="50" height="3" rx="1.5" fill="#fff" opacity="0.18" />
      {/* ribbon */}
      <rect x="28.5" y="18" width="7" height="40" fill="#c9a227" />
      <rect x="28.5" y="18" width="2" height="40" fill="#e3c766" />
      <circle cx="32" cy="18" r="3.6" fill="#e3c766" stroke="#8f7215" strokeWidth="1" />
    </svg>
  );
}

/** A Päckli as shown before unwrapping: color, topic, value, location, material (FR-25). */
export function PaeckliBox({ paeckli, size = "md" }: { paeckli: Summary; size?: "md" | "lg" }) {
  return (
    <div className="flex items-center gap-4">
      <GiftBox color={paeckli.color} className={size === "lg" ? "h-24 w-24 shrink-0" : "h-16 w-16 shrink-0"} />
      <div className="flex min-w-0 flex-col items-start text-left">
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white ${
            paeckli.color === "red" ? "bg-paeckli-red" : "bg-paeckli-green"
          }`}
        >
          {paeckliKind(paeckli.color)}
        </span>
        <span className="font-display mt-1 text-2xl font-bold leading-tight">{paeckli.topic}</span>
        <span className="tabular text-lg opacity-90">{valueText(paeckli.color, paeckli.value)}</span>
        {paeckli.location && (
          <span className="mt-0.5 flex items-center gap-1 text-base opacity-80">
            <PinIcon /> {paeckli.location}
          </span>
        )}
        {paeckli.material && <span className="mt-0.5 text-base opacity-80">Material: {paeckli.material}</span>}
      </div>
    </div>
  );
}
