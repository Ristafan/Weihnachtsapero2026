import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { useRun } from "../../lib/useRun";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import { Notice } from "../../ui/Section";
import type { Mine } from "../PlayerApp";
import { Person, TimeLeft } from "./parts";

type Pending = Extract<NonNullable<Mine["open"]>, { state: "PENDING" }>;

/** FR-28 challenger side, with the FR-29 dead-phone accept. */
export function WaitingForTarget({ sessionToken, encounter }: { sessionToken: string; encounter: Pending }) {
  const cancel = useMutation(api.encounters.cancel);
  const acceptOnBehalf = useMutation(api.encounters.acceptOnBehalf);
  const { run, pending, error } = useRun();
  const [handOver, setHandOver] = useState(false);
  const name = encounter.other.name;
  const args = { sessionToken, encounterId: encounter.encounterId };

  return (
    <Overlay label={`Warte auf ${name}`}>
      <p className="eyebrow text-center">Warte auf Antwort …</p>
      <Person {...encounter.other} pulse />
      <div className="card p-4">
        <PaeckliBox paeckli={encounter.paeckli} size="lg" />
      </div>
      <TimeLeft expiresAt={encounter.expiresAt} label="Die Anfrage läuft noch" />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="mt-auto flex flex-col gap-3">
        <Button variant="secondary" disabled={pending} onClick={() => setHandOver(true)}>
          Auf diesem Handy annehmen
        </Button>
        <Button variant="ghost" pending={pending} onClick={() => run(() => cancel(args))}>
          Abbrechen
        </Button>
      </div>
      {handOver && (
        <ConfirmDialog
          title={`Gib das Handy ${name}.`}
          confirmLabel={`Ich bin ${name} und nehme an`}
          pending={pending}
          onConfirm={async () => {
            await run(() => acceptOnBehalf(args));
            setHandOver(false);
          }}
          onCancel={() => setHandOver(false)}
        >
          <p>Für den Fall, dass das Handy von {name} leer ist. Nur antippen, wenn {name} selbst annimmt.</p>
        </ConfirmDialog>
      )}
    </Overlay>
  );
}
