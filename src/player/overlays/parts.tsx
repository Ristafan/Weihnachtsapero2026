import { formatRemaining, useServerNow } from "../../lib/clock";
import { familyColor, familyLabel } from "../../lib/format";
import { Animal, type AgeGroup } from "../../ui/Animal";

const REQUEST_MS = 120_000;

/** Shrinking time bar + "m:ss" for a pending request. */
export function TimeLeft({ expiresAt, label }: { expiresAt: number; label: string }) {
  const now = useServerNow();
  const remaining = Math.max(0, expiresAt - now);
  const fraction = Math.min(1, remaining / REQUEST_MS);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-sm font-semibold opacity-80">
        <span>{label}</span>
        <span className="tabular">{formatRemaining(remaining)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-cream/15">
        <div className="h-full rounded-full bg-gold transition-[width] duration-300 ease-linear" style={{ width: `${fraction * 100}%` }} />
      </div>
    </div>
  );
}

/** Large character with name and family, used on request screens. */
export function Person({
  playerId,
  name,
  familyName,
  colorKey,
  photoUrl = null,
  ageGroup = null,
  pulse = false,
}: {
  playerId: string;
  name: string;
  familyName: string;
  colorKey: string;
  photoUrl?: string | null;
  ageGroup?: AgeGroup | null;
  pulse?: boolean;
}) {
  const color = familyColor(colorKey);
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative">
        <div
          className={`absolute inset-x-2 bottom-1 top-6 rounded-full ${pulse ? "animate-pulse" : ""}`}
          style={{ background: `radial-gradient(circle, ${color.hex}66, transparent 70%)` }}
        />
        <div className="relative" style={{ animation: "bob 3s ease-in-out infinite" }}>
          <Animal seed={playerId} sweater={color.hex} size={112} title={name} photoUrl={photoUrl} age={ageGroup} />
        </div>
      </div>
      <p className="font-display mt-1 text-[2rem] font-extrabold leading-tight tracking-tight">{name}</p>
      <p className="mt-1 flex items-center gap-1.5 text-base opacity-80">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color.hex }} />
        {familyLabel(familyName)}
      </p>
    </div>
  );
}
