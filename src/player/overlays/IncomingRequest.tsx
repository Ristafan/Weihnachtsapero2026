import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useRun } from "../../lib/useRun";
import { Button } from "../../ui/Button";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import { Notice } from "../../ui/Section";
import type { Mine } from "../PlayerApp";
import { Person, TimeLeft } from "./parts";

type Pending = Extract<NonNullable<Mine["open"]>, { state: "PENDING" }>;

/** FR-28 target side: challenger + family, Päckli summary, Annehmen / Ablehnen. */
export function IncomingRequest({ sessionToken, encounter }: { sessionToken: string; encounter: Pending }) {
  const accept = useMutation(api.encounters.accept);
  const decline = useMutation(api.encounters.decline);
  const { run, pending, error } = useRun();
  const args = { sessionToken, encounterId: encounter.encounterId };

  return (
    <Overlay label="Neue Herausforderung">
      <p className="eyebrow text-center">Du wirst herausgefordert</p>
      <Person {...encounter.other} />
      <div className="card p-4">
        <PaeckliBox paeckli={encounter.paeckli} size="lg" />
      </div>
      <TimeLeft expiresAt={encounter.expiresAt} label="Zeit zum Antworten" />
      {error && <Notice tone="error">{error}</Notice>}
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
