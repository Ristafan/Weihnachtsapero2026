import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { useRun } from "../lib/useRun";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";

const PHASE_LABEL: Record<string, string> = {
  LOBBY: "Lobby (vor dem Start)",
  RUNNING: "Spiel läuft",
  COUNTDOWN: "Countdown zur Familienrunde",
  FAMILIENRUNDE: "Familienrunde",
  FINISHED: "Beendet",
};

/** FR-47 (partial): phase, counts and "Spiel starten". The other phase buttons follow. */
export function GamePanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.dashboard, { adminToken });
  const start = useMutation(api.game.start);
  const { run, pending, error } = useRun();
  const [confirming, setConfirming] = useState(false);

  if (!data) return null;
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-pine-light p-5">
      <h2 className="text-2xl font-bold">Spiel</h2>
      <p className="text-xl">
        Phase: <strong>{PHASE_LABEL[data.phase] ?? data.phase}</strong>
      </p>
      <p>
        Spieler: {data.players.active} aktiv, {data.players.gone} gegangen · Begegnungen: {data.encounters.pending} offen,{" "}
        {data.encounters.active} laufend, {data.encounters.completed} gespielt
      </p>
      {error && <p role="alert">{error}</p>}
      {data.phase === "LOBBY" && <Button onClick={() => setConfirming(true)}>Spiel starten</Button>}
      {confirming && (
        <ConfirmDialog
          title="Spiel jetzt starten?"
          confirmLabel="Ja, Spiel starten"
          pending={pending}
          onConfirm={async () => {
            await run(() => start({ adminToken }));
            setConfirming(false);
          }}
          onCancel={() => setConfirming(false)}
        >
          <p className="text-xl">Ab dann können alle herausfordern.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
