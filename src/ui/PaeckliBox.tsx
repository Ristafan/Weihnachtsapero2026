import { paeckliKind, valueText, type PaeckliColor } from "../lib/format";

type Summary = { color: PaeckliColor; topic: string; value: number; location: string | null };

/** A red or green gift box drawn in CSS (box, gold ribbon, bow) with its summary. */
export function PaeckliBox({ paeckli, size = "md" }: { paeckli: Summary; size?: "md" | "lg" }) {
  const box = paeckli.color === "red" ? "var(--color-paeckli-red)" : "var(--color-paeckli-green)";
  const dim = size === "lg" ? "h-28 w-28" : "h-20 w-20";
  return (
    <div className="flex items-center gap-4">
      <div className={`relative shrink-0 ${dim}`} aria-hidden="true">
        {/* bow */}
        <div className="absolute left-1/2 top-0 h-[22%] w-[30%] -translate-x-full rotate-[-20deg] rounded-full border-4 border-gold" />
        <div className="absolute left-1/2 top-0 h-[22%] w-[30%] rotate-[20deg] rounded-full border-4 border-gold" />
        {/* box with ribbon cross */}
        <div
          className="absolute inset-x-0 bottom-0 top-[18%] rounded-lg shadow-md"
          style={{
            background: `linear-gradient(90deg, transparent 43%, var(--color-gold) 43% 57%, transparent 57%),
              linear-gradient(0deg, transparent 43%, var(--color-gold) 43% 57%, transparent 57%), ${box}`,
          }}
        />
      </div>
      <div className="flex min-w-0 flex-col text-left">
        <span className="text-base font-semibold uppercase tracking-wide opacity-80">{paeckliKind(paeckli.color)}</span>
        <span className="text-2xl font-bold leading-tight">{paeckli.topic}</span>
        <span className="text-lg">{valueText(paeckli.color, paeckli.value)}</span>
        {paeckli.location && <span className="text-base opacity-80">Ort: {paeckli.location}</span>}
      </div>
    </div>
  );
}
