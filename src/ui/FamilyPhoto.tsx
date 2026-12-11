import { Animal, type AgeGroup } from "./Animal";
import { hashSeed } from "./seed";

export type PhotoMember = { playerId: string; name: string; gone?: boolean; isMe?: boolean; hasHat?: boolean; photoUrl?: string | null; ageGroup?: AgeGroup | null };

/**
 * Members as a group photo: rows of animal characters with name tags above
 * their heads. Back rows stand higher, a bit smaller and staggered, so the
 * picture grows as the family grows.
 */
export function FamilyPhoto({
  members,
  color,
  size = 64,
  perRow = 5,
  large = false,
}: {
  members: PhotoMember[];
  color: string;
  size?: number;
  perRow?: number;
  /** Bigger name tags (TV). */
  large?: boolean;
}) {
  if (members.length === 0) {
    return <p className="py-6 text-center text-base opacity-70">Noch niemand da. Die Ersten kommen bestimmt gleich.</p>;
  }

  // Front row first in `rows`; back rows get the extra people (they stand).
  const rowCount = Math.ceil(members.length / perRow);
  const base = Math.floor(members.length / rowCount);
  const extra = members.length % rowCount;
  const sizes = Array.from({ length: rowCount }, (_, i) => base + (i >= rowCount - extra ? 1 : 0));
  // Fill back rows first so the newest arrivals end up in front.
  const rows: PhotoMember[][] = [];
  let cursor = 0;
  for (let i = rowCount - 1; i >= 0; i--) {
    rows[i] = members.slice(cursor, cursor + sizes[i]);
    cursor += sizes[i];
  }

  const charHeight = (size * 82) / 60;
  const labelSpace = large ? 34 : 22;
  // Back rows stand a head plus a name tag higher, so tags never cover faces.
  const rise = size * 1.15;
  const height = charHeight + labelSpace + (rowCount - 1) * rise + 8;

  return (
    <div className="relative w-full overflow-hidden" style={{ height }}>
      {/* floor shadow */}
      <div
        className="absolute inset-x-[8%] bottom-0 h-6 rounded-[50%]"
        style={{ background: "radial-gradient(ellipse at center, rgb(0 0 0 / 0.35), transparent 70%)" }}
      />
      {rows.map((row, rowIndex) => {
        const scale = 1 - rowIndex * 0.06;
        const step = size * 1.1 * scale;
        // Equal-sized rows would hide people behind each other: shift by half a step.
        const stagger = rowIndex > 0 && row.length === rows[rowIndex - 1].length ? step / 2 : 0;
        return row.map((m, j) => {
          const offset = (j - (row.length - 1) / 2) * step + stagger;
          const delay = -(hashSeed(m.playerId) % 2400);
          return (
            <div
              key={m.playerId}
              className="absolute flex flex-col items-center"
              style={{
                left: `calc(50% + ${offset}px)`,
                bottom: 4 + rowIndex * rise,
                transform: `translateX(-50%) scale(${scale})`,
                transformOrigin: "bottom center",
                zIndex: 20 - rowIndex,
                animation: "pop 0.5s ease-out both",
              }}
            >
              <span
                className={`mb-0.5 truncate rounded-md font-bold ${large ? "max-w-[9rem] px-2 py-0.5 text-[18px] leading-6" : "max-w-[5.5rem] px-1.5 py-px text-[11px] leading-4"} ${
                  m.isMe ? "bg-gold text-pine-deep" : "bg-pine-deep/80 text-cream"
                }`}
              >
                {m.name}
              </span>
              <div
                className={m.gone ? "opacity-35 grayscale" : ""}
                style={{ animation: m.gone ? undefined : `bob 3.2s ease-in-out ${delay}ms infinite` }}
              >
                <Animal seed={m.playerId} sweater={color} size={size} hat={m.hasHat} photoUrl={m.photoUrl} age={m.ageGroup} title={m.gone ? `${m.name} (gegangen)` : m.name} />
              </div>
            </div>
          );
        });
      })}
    </div>
  );
}
