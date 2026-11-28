import { familyColor, familyLabel } from "../lib/format";
import { HatIcon } from "../ui/HatIcon";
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
        <p className="text-[2.4em] font-bold text-gold">Das Spiel ist vorbei!</p>
        <p className="mt-[0.5em] text-[1.2em]">Gleich kommt die Auflösung …</p>
      </div>
    );
  }

  if (step <= familyCount) {
    // Revealed so far: the last `step` families, shown best-first so the newest is on top.
    const revealed = finale.familiesLastToFirst.slice(0, step).reverse();
    return (
      <div className="m-auto flex w-[80%] flex-col gap-[0.4em]">
        <h2 className="mb-[0.3em] text-center text-[1.4em] font-bold text-gold">Die Familien</h2>
        {revealed.map((f, i) => {
          const color = familyColor(f.colorKey);
          return (
            <div
              key={f.familyId}
              className={`flex items-center gap-[0.8em] rounded-[0.5em] px-[0.8em] py-[0.4em] ${i === 0 ? "animate-[fadein_0.8s_ease-out] text-[1.3em]" : ""}`}
              style={{ backgroundColor: color.hex, color: color.fg }}
            >
              <span className="w-[1.8em] text-right font-bold">{f.place}.</span>
              <span className="flex-1 truncate font-bold">{familyLabel(f.name)}</span>
              <span className="font-bold">{"points" in f ? `${f.points} Punkte` : ""}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (step === familyCount + 1) {
    return (
      <div className="m-auto flex flex-col items-center gap-[0.5em] text-center">
        <HatIcon className="h-[3.5em] w-auto" />
        <p className="text-[1.2em] text-gold">{finale.winners.length > 1 ? "Die Gewinner" : "Gewinner der Weihnachtsmütze"}</p>
        {finale.winners.length === 0 ? (
          <p className="text-[2em] font-bold">Niemand hat Punkte.</p>
        ) : (
          finale.winners.map((w) => (
            <p key={w.name} className="animate-[fadein_0.8s_ease-out] text-[2.6em] font-bold">
              <span
                className="mr-[0.3em] inline-block h-[0.6em] w-[0.6em] rounded-full align-middle"
                style={{ backgroundColor: familyColor(w.colorKey).hex }}
              />
              {w.name} · {w.points} Punkte
            </p>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="m-auto text-center">
      <p className="text-[3em] font-bold text-gold">Danke!</p>
      <p className="mt-[0.4em] text-[1.3em]">Schöne Weihnachten und es guets Neus.</p>
    </div>
  );
}
