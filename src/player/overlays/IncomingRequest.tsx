import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { formatRemaining, useServerNow } from "../../lib/clock";
import { familyColor, familyLabel } from "../../lib/format";
import { useRun } from "../../lib/useRun";
import { Button } from "../../ui/Button";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import type { Mine } from "../PlayerApp";

type Pending = Extract<NonNullable<Mine["open"]>, { state: "PENDING" }>;

/** FR-28 target side: challenger + family, Päckli summary, Annehmen / Ablehnen. */
export function IncomingRequest({ sessionToken, encounter }: { sessionToken: string; encounter: Pending }) {
  const accept = useMutation(api.encounters.accept);
  const decline = useMutation(api.encounters.decline);
  const { run, pending, error } = useRun();
  const now = useServerNow();
  const color = familyColor(encounter.other.colorKey);
  const args = { sessionToken, encounterId: encounter.encounterId };

  return (
    <Overlay label="Neue Herausforderung">
      <p className="text-xl">Neue Herausforderung!</p>
      <div className="rounded-3xl px-5 py-5" style={{ backgroundColor: color.hex, color: color.fg }}>
        <p className="text-3xl font-bold leading-tight">{encounter.other.name}</p>
        <p className="text-xl">aus {familyLabel(encounter.other.familyName)}</p>
      </div>
      <div className="rounded-2xl bg-pine-light p-4">
        <PaeckliBox paeckli={encounter.paeckli} size="lg" />
      </div>
      <p className="text-lg">Noch {formatRemaining(encounter.expiresAt - now)} zum Antworten.</p>
      {error && <p role="alert" className="text-lg">{error}</p>}
      <div className="mt-auto flex flex-col gap-3">
        <Button onClick={() => run(() => accept(args))} pending={pending}>
          Annehmen
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => run(() => decline(args))}>
          Ablehnen
        </Button>
      </div>
    </Overlay>
  );
}
