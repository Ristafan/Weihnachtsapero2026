import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatRemaining, useClockSync, useServerNow } from "../lib/clock";
import { familyColor, familyLabel } from "../lib/format";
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

const inputClass =
  "min-h-12 rounded-xl border-2 border-cream/40 bg-pine px-3 text-lg text-cream outline-none focus:border-gold";

/** FR-47: phase, counts, and every phase action behind a confirmation. */
export function GamePanel({ adminToken }: { adminToken: string }) {
  useClockSync();
  const data = useQuery(api.admin.dashboard, { adminToken });
  const status = useQuery(api.game.status);
  if (!data || !status) return null;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-cream/15 bg-pine-deep/70 p-4">
      <h2 className="text-xl font-bold">Spiel</h2>
      <p className="text-xl">
        Phase: <strong>{PHASE_LABEL[data.phase] ?? data.phase}</strong>
      </p>
      {status.phase === "COUNTDOWN" && status.countdownEndsAt && <CountdownLine endsAt={status.countdownEndsAt} />}
      <p>
        Spieler: {data.players.active} aktiv, {data.players.gone} gegangen · Begegnungen: {data.encounters.pending} offen,{" "}
        {data.encounters.active} laufend, {data.encounters.completed} gespielt
      </p>

      {data.phase === "LOBBY" && <StartGame adminToken={adminToken} />}
      {data.phase === "RUNNING" && <StartCountdown adminToken={adminToken} />}
      {(data.phase === "COUNTDOWN" || data.phase === "FAMILIENRUNDE") && <FamilienrundeResults adminToken={adminToken} />}
      {data.phase === "FINISHED" && <Finale adminToken={adminToken} />}
      <ResetGame adminToken={adminToken} />
    </section>
  );
}

function CountdownLine({ endsAt }: { endsAt: number }) {
  const now = useServerNow();
  return <p className="text-2xl font-bold text-gold">Familienrunde in {formatRemaining(endsAt - now)}</p>;
}

function StartGame({ adminToken }: { adminToken: string }) {
  const start = useMutation(api.game.start);
  const { run, pending, error } = useRun();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => setConfirming(true)}>Spiel starten</Button>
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
    </>
  );
}

function StartCountdown({ adminToken }: { adminToken: string }) {
  const startCountdown = useMutation(api.game.startCountdown);
  const { run, pending, error } = useRun();
  const [minutes, setMinutes] = useState("10");
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <label className="flex items-center gap-3">
        <span>Minuten bis zur Familienrunde</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={120}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          className={`${inputClass} w-24`}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => setConfirming(true)}>Finale Familienrunde</Button>
      {confirming && (
        <ConfirmDialog
          title={`Countdown von ${minutes} Minuten starten?`}
          confirmLabel="Ja, Countdown starten"
          pending={pending}
          onConfirm={async () => {
            await run(() => startCountdown({ adminToken, minutes: Number(minutes) }));
            setConfirming(false);
          }}
          onCancel={() => setConfirming(false)}
        >
          <p className="text-xl">Ab sofort gibt es keine neuen Herausforderungen mehr. Laufende dürfen fertig gespielt werden.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

type FamiliesData = FunctionReturnType<typeof api.admin.families>;

/** Table points for a place; tied families share the points of their place (FR-44). */
const tablePoints = (table: number[], place: number) => table[place - 1] ?? 0;

/** FR-44: placement per family, points prefilled from the table and editable. */
function FamilienrundeResults({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.families, { adminToken });
  if (!data) return null;
  return <ResultsForm adminToken={adminToken} data={data} />;
}

function ResultsForm({ adminToken, data }: { adminToken: string; data: FamiliesData }) {
  const submit = useMutation(api.game.submitFamilienrunde);
  const { run, pending, error } = useRun();
  const [confirming, setConfirming] = useState(false);
  const [rows, setRows] = useState(() =>
    data.families.map((f, i) => ({ familyId: f.familyId, place: i + 1, points: String(tablePoints(data.familienrundeTable, i + 1)) })),
  );
  const count = data.families.length;
  const nameOf = new Map(data.families.map((f) => [f.familyId, f]));

  const setPlace = (familyId: Id<"families">, place: number) =>
    setRows((rs) => rs.map((r) => (r.familyId === familyId ? { ...r, place, points: String(tablePoints(data.familienrundeTable, place)) } : r)));
  const setPoints = (familyId: Id<"families">, points: string) =>
    setRows((rs) => rs.map((r) => (r.familyId === familyId ? { ...r, points } : r)));
  const valid = rows.every((r) => /^-?\d+$/.test(r.points.trim()));

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">Familienrunde-Ergebnis</h3>
      {rows.map((r) => {
        const family = nameOf.get(r.familyId)!;
        return (
          <div key={r.familyId} className="flex flex-wrap items-center gap-2">
            <span className="h-5 w-5 rounded-full" style={{ backgroundColor: familyColor(family.colorKey).hex }} />
            <span className="min-w-32 flex-1 font-bold">{familyLabel(family.name)}</span>
            <label className="flex items-center gap-1">
              Platz
              <select value={r.place} onChange={(e) => setPlace(r.familyId, Number(e.target.value))} className={inputClass}>
                {Array.from({ length: count }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              Punkte
              <input
                inputMode="numeric"
                value={r.points}
                onChange={(e) => setPoints(r.familyId, e.target.value)}
                className={`${inputClass} w-20`}
              />
            </label>
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <Button disabled={!valid} onClick={() => setConfirming(true)}>
        Ergebnis bestätigen und Spiel beenden
      </Button>
      {confirming && (
        <ConfirmDialog
          title="Ergebnis eintragen und Spiel beenden?"
          confirmLabel="Ja, Spiel beenden"
          pending={pending}
          onConfirm={async () => {
            await run(() =>
              submit({
                adminToken,
                entries: rows.map((r) => ({ familyId: r.familyId, place: r.place, points: Number(r.points.trim()) })),
              }),
            );
            setConfirming(false);
          }}
          onCancel={() => setConfirming(false)}
        >
          <ul className="text-xl">
            {[...rows]
              .sort((a, b) => a.place - b.place)
              .map((r) => (
                <li key={r.familyId}>
                  {r.place}. {familyLabel(nameOf.get(r.familyId)!.name)}: +{r.points}
                </li>
              ))}
          </ul>
          <p className="text-xl">Laufende Herausforderungen werden abgebrochen. Danach zeigt der Fernseher die Punkte.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function Finale({ adminToken }: { adminToken: string }) {
  const step = useMutation(api.game.finaleStep);
  const tv = useQuery(api.tv.state);
  const { run, pending, error } = useRun();
  const current = tv?.finale?.step ?? 0;
  const last = tv?.finale?.lastStep ?? 0;
  const stage = tv?.finale?.stage;
  const families = tv?.finale?.familiesLastToFirst ?? [];

  let label = "Noch nichts aufgedeckt";
  if (stage?.kind === "families") {
    label =
      stage.revealed === families.length
        ? "Platz 2 und 1 der Familien aufgedeckt"
        : `Familie auf Platz ${families[stage.revealed - 1]?.place ?? "?"} aufgedeckt (${familyLabel(families[stage.revealed - 1]?.name ?? "")})`;
  } else if (stage?.kind === "players") label = `Spieler: Platz ${stage.fromPlace} aufgedeckt`;
  else if (stage?.kind === "thanks") label = "Danke-Bildschirm";
  else if (stage?.kind === "analytics") label = "Analytik (letzter Bildschirm)";

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">Finale auf dem Fernseher</h3>
      <p className="text-lg">{label}</p>
      {error && <p role="alert">{error}</p>}
      <Button pending={pending} disabled={current >= last} onClick={() => run(() => step({ adminToken, direction: "next" }))}>
        Weiter
      </Button>
      <Button variant="ghost" disabled={pending || current <= 0} onClick={() => run(() => step({ adminToken, direction: "back" }))}>
        Zurück
      </Button>
    </div>
  );
}

/** FR-56: reset behind a second confirmation. */
function ResetGame({ adminToken }: { adminToken: string }) {
  const reset = useMutation(api.game.reset);
  const { run, pending, error } = useRun();
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  return (
    <div className="mt-4 border-t border-cream/20 pt-4">
      {error && <p role="alert">{error}</p>}
      <button onClick={() => setStage(1)} className="min-h-12 rounded-xl border-2 border-cream/40 px-4 font-bold">
        Spiel zurücksetzen (Test)
      </button>
      {stage === 1 && (
        <ConfirmDialog
          title="Spiel zurücksetzen?"
          confirmLabel="Weiter"
          onConfirm={() => setStage(2)}
          onCancel={() => setStage(0)}
        >
          <p className="text-xl">
            Alle Spieler, Begegnungen, Punkte und der Feed werden gelöscht. Päckli und gedruckte Karten bleiben.
          </p>
        </ConfirmDialog>
      )}
      {stage === 2 && (
        <ConfirmDialog
          title="Wirklich alles löschen?"
          confirmLabel="Ja, alles löschen"
          pending={pending}
          onConfirm={async () => {
            await run(() => reset({ adminToken, confirm: "RESET" }));
            setStage(0);
          }}
          onCancel={() => setStage(0)}
        >
          <p className="text-xl">Das kann man nicht rückgängig machen. Mach vorher einen Export, falls du die Daten brauchst.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
