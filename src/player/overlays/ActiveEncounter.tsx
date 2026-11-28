import { paeckliKind, valueText } from "../../lib/format";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import type { Mine } from "../PlayerApp";

type Active = Extract<NonNullable<Mine["open"]>, { state: "ACTIVE" }>;

/**
 * Both phones show the unwrapped Päckli. Day 2 shows the content only;
 * send back, results and abort follow with day 3 (Tue 1 Dec).
 */
export function ActiveEncounter({ encounter }: { encounter: Active }) {
  const p = encounter.paeckli;
  return (
    <Overlay label={p.title}>
      <p className="text-lg">
        {paeckliKind(p.color)} mit {encounter.other.name} · {valueText(p.color, p.value)}
      </p>
      <PaeckliBox paeckli={p} size="lg" />
      <h2 className="text-3xl font-bold leading-tight text-gold">{p.title}</h2>
      <p className="whitespace-pre-line text-xl">{p.instructions}</p>
      {p.location && <p className="text-lg">Ort: {p.location}</p>}
    </Overlay>
  );
}
