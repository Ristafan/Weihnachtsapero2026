import { familyColor, familyLabel } from "../lib/format";
import { Animal } from "../ui/Animal";
import type { TvState } from "./TvScreen";

type Finale = NonNullable<TvState["finale"]>;

/**
 * FR-45, stepped by the admin: 1..F families from last to first (with points),
 * F+1 the individual winner, F+2 "Danke".
 */
export function FinaleReveal({ finale }: { finale: Finale }) {
  const familyCount = finale.familiesLastToFirst.length;
  const step = finale.step;

  if (step === 0) {
    return (
      <div className="m-auto text-center">
        <p className="eyebrow !text-[0.7em]">Finale</p>
        <p className="font-display mt-[0.2em] text-[3em] font-extrabold leading-none tracking-tight text-gold">Das Spiel ist vorbei!</p>
        <p className="mt-[0.6em] text-[1.2em]">Gleich kommt die Auflösung …</p>
      </div>
    );
  }

  if (step <= familyCount) {
    // Revealed so far: the last `step` families, best-first so the newest is on top.
    const revealed = finale.familiesLastToFirst.slice(0, step).reverse();
    return (
      <div className="m-auto flex w-[78%] flex-col gap-[0.45em]">
        <h2 className="mb-[0.3em] text-center text-[1.5em] font-extrabold tracking-tight text-gold">Die Familien</h2>
        {revealed.map((f, i) => {
          const color = familyColor(f.colorKey);
          const newest = i === 0;
          return (
            <div
              key={f.familyId}
              className={`flex items-center gap-[0.7em] rounded-[0.5em] px-[0.8em] ${newest ? "py-[0.5em] text-[1.35em]" : "py-[0.3em]"}`}
              style={{
                backgroundColor: color.hex,
                color: color.fg,
                backgroundImage: "linear-gradient(135deg, rgb(255 255 255 / 0.18), transparent 50%)",
                animation: newest ? "pop 0.7s ease-out" : undefined,
              }}
            >
              <span className="font-display tabular w-[1.6em] text-right font-extrabold">{f.place}.</span>
              <span className="font-display flex-1 truncate font-extrabold">{familyLabel(f.name)}</span>
              <span className="font-display tabular font-extrabold">{"points" in f ? `${f.points}` : ""}</span>
              <span className="text-[0.6em] font-bold opacity-80">Punkte</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (step === familyCount + 1) {
    return (
      <div className="m-auto flex flex-col items-center text-center">
        <p className="eyebrow !text-[0.7em]">Gewinner der Weihnachtsmütze</p>
        {finale.winners.length === 0 ? (
          <p className="font-display mt-[0.3em] text-[2em] font-extrabold">Niemand hat Punkte.</p>
        ) : (
          <div className="mt-[0.3em] flex items-end justify-center gap-[1.2em]">
            {finale.winners.map((w) => (
              <div key={w.playerId} className="flex flex-col items-center" style={{ animation: "pop 0.8s ease-out" }}>
                <Animal seed={w.playerId} sweater={familyColor(w.colorKey).hex} size={220} hat photoUrl={w.photoUrl} className="h-[6.5em] w-auto" />
                <p className="font-display text-[2.6em] font-extrabold leading-none tracking-tight">{w.name}</p>
                <p className="font-display tabular mt-[0.2em] text-[1.3em] font-bold text-gold">{w.points} Punkte</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="m-auto text-center">
      <p className="font-display text-[4em] font-extrabold leading-none tracking-tight text-gold">Danke!</p>
      <p className="mt-[0.5em] text-[1.3em]">Schöne Weihnachten und es guets Neus.</p>
    </div>
  );
}
