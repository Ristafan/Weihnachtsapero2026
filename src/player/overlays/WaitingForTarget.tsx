import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { formatRemaining, useServerNow } from "../../lib/clock";
import { useRun } from "../../lib/useRun";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import type { Mine } from "../PlayerApp";

type Pending = Extract<NonNullable<Mine["open"]>, { state: "PENDING" }>;

/** FR-28 challenger side, with the FR-29 dead-phone accept. */
export function WaitingForTarget({ sessionToken, encounter }: { sessionToken: string; encounter: Pending }) {
  const cancel = useMutation(api.encounters.cancel);
  const acceptOnBehalf = useMutation(api.encounters.acceptOnBehalf);
  const { run, pending, error } = useRun();
  const [handOver, setHandOver] = useState(false);
  const now = useServerNow();
  const name = encounter.other.name;
  const args = { sessionToken, encounterId: encounter.encounterId };

  if (handOver) {
    return (
      <ConfirmDialog
        title={`Gib das Handy ${name}.`}
        confirmLabel={`Ich bin ${name} und nehme an`}
        pending={pending}
        onConfirm={() => run(() => acceptOnBehalf(args))}
        onCancel={() => setHandOver(false)}
      >
        <p className="text-xl">Nur antippen, wenn {name} selbst annimmt.</p>
        {error && <p role="alert" className="text-lg">{error}</p>}
      </ConfirmDialog>
    );
  }

  return (
    <Overlay label={`Warte auf ${name}`}>
      <h2 className="text-3xl font-bold leading-tight text-gold">Warte auf {name} …</h2>
      <div className="rounded-2xl bg-pine-light p-4">
        <PaeckliBox paeckli={encounter.paeckli} size="lg" />
      </div>
      <p className="text-lg">Die Anfrage läuft noch {formatRemaining(encounter.expiresAt - now)}.</p>
      {error && <p role="alert" className="text-lg">{error}</p>}
      <div className="mt-auto flex flex-col gap-3">
        <Button variant="secondary" disabled={pending} onClick={() => setHandOver(true)}>
          Auf diesem Handy annehmen
        </Button>
        <Button variant="ghost" pending={pending} onClick={() => run(() => cancel(args))}>
          Abbrechen
        </Button>
      </div>
    </Overlay>
  );
}
