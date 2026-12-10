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

const GAMES = [1, 2, 3] as const;
const GAME_TITLE: Record<number, string> = { 1: "Spiel 1", 2: "Spiel 2", 3: "Spiel 3 · Quiz" };

/** FR-44: three games, each entered on its own and correctable; then "Spiel beenden". Game 3 is the quiz (FR-44a). */
function FamilienrundeResults({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.families, { adminToken });
  const [chosen, setChosen] = useState<number | null>(null);
  if (!data) return null;
  const done = new Set(data.familienrundeResults.map((r) => r.game));
  const current = chosen ?? GAMES.find((g) => !done.has(g)) ?? 3;

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">Familienrunde</h3>
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Spiele der Familienrunde">
        {GAMES.map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={current === g}
            onClick={() => setChosen(g)}
            className={`min-h-12 rounded-xl px-2 text-base font-bold ${current === g ? "bg-gold text-pine-deep" : "border-2 border-cream/30"}`}
          >
            {GAME_TITLE[g]}
            <span className="block text-sm font-semibold opacity-80">{done.has(g) ? "eingetragen" : "offen"}</span>
          </button>
        ))}
      </div>
      {current === 3 && done.has(1) && done.has(2) && <QuizPanel adminToken={adminToken} />}
      <GameResult key={current} adminToken={adminToken} data={data} game={current} ready={current !== 3 || (done.has(1) && done.has(2))} />
      {GAMES.every((g) => done.has(g)) && <FinishGame adminToken={adminToken} />}
    </div>
  );
}

/** One game: its saved result, or the form (also to correct games 1 and 2). */
function GameResult({ adminToken, data, game, ready }: { adminToken: string; data: FamiliesData; game: number; ready: boolean }) {
  const saved = data.familienrundeResults.find((r) => r.game === game);
  const [editing, setEditing] = useState(!saved);
  const nameOf = new Map(data.families.map((f) => [f.familyId, f]));

  if (saved && !editing) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-cream/15 p-3">
        <p className="font-bold">{GAME_TITLE[game]}: eingetragen</p>
        <ul>
          {[...saved.entries]
            .sort((a, b) => a.place - b.place)
            .map((e) => (
              <li key={e.familyId}>
                {e.place}. {familyLabel(nameOf.get(e.familyId)?.name ?? "?")}: +{e.points}
              </li>
            ))}
        </ul>
        <button onClick={() => setEditing(true)} className="min-h-12 self-start rounded-xl border-2 border-cream/40 px-4 font-bold">
          Korrigieren
        </button>
      </div>
    );
  }
  if (!ready) {
    return <p className="text-lg">Trage zuerst Spiel 1 und Spiel 2 ein. Danach sehen alle die zehn Quizfragen, auf dem Fernseher und auf dem Handy.</p>;
  }
  return <ResultsForm adminToken={adminToken} data={data} game={game} saved={saved?.entries} onDone={() => setEditing(false)} />;
}

function ResultsForm(props: {
  adminToken: string;
  data: FamiliesData;
  game: number;
  saved?: { familyId: Id<"families">; place: number; points: number }[];
  onDone: () => void;
}) {
  const { adminToken, data, game } = props;
  const submit = useMutation(api.game.submitFamilienrunde);
  const { run, pending, error } = useRun();
  const [confirming, setConfirming] = useState(false);
  const [rows, setRows] = useState(() =>
    data.families.map((f, i) => {
      const old = props.saved?.find((e) => e.familyId === f.familyId);
      return old
        ? { familyId: f.familyId, place: old.place, points: String(old.points) }
        : { familyId: f.familyId, place: i + 1, points: String(tablePoints(data.familienrundeTable, i + 1)) };
    }),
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
      <h4 className="text-lg font-bold">{GAME_TITLE[game]}: Ergebnis{props.saved ? " korrigieren" : ""}</h4>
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
        Ergebnis {GAME_TITLE[game]} speichern
      </Button>
      {props.saved && (
        <Button variant="ghost" onClick={props.onDone}>
          Abbrechen
        </Button>
      )}
      {confirming && (
        <ConfirmDialog
          title={`Ergebnis ${GAME_TITLE[game]} eintragen?`}
          confirmLabel="Ja, eintragen"
          pending={pending}
          onConfirm={async () => {
            const result = await run(() =>
              submit({
                adminToken,
                game,
                entries: rows.map((r) => ({ familyId: r.familyId, place: r.place, points: Number(r.points.trim()) })),
              }),
            );
            setConfirming(false);
            if (result?.ok) props.onDone();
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
          {props.saved && <p className="text-xl">Nur die Differenz zum alten Ergebnis wird gebucht.</p>}
          <p className="text-xl">Laufende Herausforderungen werden abgebrochen. Du kannst das Ergebnis später noch korrigieren.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** FR-44: after all three games: end the game, then the finale reveal starts. */
function FinishGame({ adminToken }: { adminToken: string }) {
  const finish = useMutation(api.game.finish);
  const { run, pending, error } = useRun();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-col gap-2 border-t border-cream/20 pt-3">
      <p className="text-lg">Alle drei Spiele sind eingetragen.</p>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => setConfirming(true)}>Spiel beenden und Finale starten</Button>
      {confirming && (
        <ConfirmDialog
          title="Spiel beenden?"
          confirmLabel="Ja, Spiel beenden"
          pending={pending}
          onConfirm={async () => {
            await run(() => finish({ adminToken }));
            setConfirming(false);
          }}
          onCancel={() => setConfirming(false)}
        >
          <p className="text-xl">Danach lassen sich die Ergebnisse nicht mehr korrigieren. Der Fernseher zeigt die Punkte und das Finale beginnt.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

type Quiz = FunctionReturnType<typeof api.quiz.answers>;

/** FR-44a: answer sheet for the quiz master, plus the TV reveal controls. */
function QuizPanel({ adminToken }: { adminToken: string }) {
  const quiz = useQuery(api.quiz.answers, { adminToken });
  const step = useMutation(api.quiz.step);
  const { run, pending, error } = useRun();
  if (!quiz) return null;
  const total = quiz.answers.length;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-gold/50 p-3">
      <h4 className="text-lg font-bold">Quiz: Auflösung</h4>
      <p className="text-base">Fernseher und Handys zeigen die zehn Fragen, damit die Familien raten können. Mit «Frage 1 zeigen» beginnt die Auflösung.</p>
      <p className="text-base opacity-80">Live aus den Spieldaten. Gezählt werden gespielte Begegnungen (abgeschlossen, nicht annulliert).</p>
      <ol className="flex flex-col gap-3">
        {quiz.answers.map((a, i) => (
          <QuizRow key={a.key} n={i + 1} answer={a} onTv={quiz.step === i + 1} />
        ))}
      </ol>
      <div className="sticky bottom-2 flex flex-col gap-2 rounded-lg bg-pine-deep/95 p-2">
        <p className="font-bold">
          Fernseher: {quiz.step === 0 ? "zeigt keine Frage" : `Frage ${quiz.step} von ${total}`}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="grid grid-cols-3 gap-2">
          <button className={smallBtn} disabled={pending || quiz.step <= 0} onClick={() => run(() => step({ adminToken, to: "back" }))}>
            Zurück
          </button>
          <button className={`${smallBtn} bg-gold text-pine-deep`} disabled={pending || quiz.step >= total} onClick={() => run(() => step({ adminToken, to: "next" }))}>
            {quiz.step === 0 ? "Frage 1 zeigen" : "Nächste Frage"}
          </button>
          <button className={smallBtn} disabled={pending || quiz.step === 0} onClick={() => run(() => step({ adminToken, to: "hide" }))}>
            Ausblenden
          </button>
        </div>
      </div>
    </div>
  );
}

const smallBtn = "min-h-12 rounded-xl border-2 border-cream/40 px-2 font-bold disabled:opacity-40";

function QuizRow({ n, answer, onTv }: { n: number; answer: Quiz["answers"][number]; onTv: boolean }) {
  const time = answer.at ? new Date(answer.at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" }) + ": " : "";
  return (
    <li className={`rounded-lg p-2 ${onTv ? "bg-gold/15 ring-2 ring-gold" : "bg-pine"}`}>
      <p className="font-bold">
        {n}. {answer.question}
      </p>
      <p className="mt-1 text-lg">
        <strong className="text-gold">
          {answer.winners.length === 0 ? "Niemand" : answer.winners.map((group) => group.map((f) => familyLabel(f.name)).join(" + ")).join(" / ")}
        </strong>{" "}
        · {time}
        {answer.detail}
      </p>
      {answer.values.length > 0 && (
        <details className="mt-1 text-base opacity-85">
          <summary className="cursor-pointer">Alle Familien</summary>
          <ul>
            {answer.values.map((v) => (
              <li key={v.label}>
                {familyLabel(v.label)}: {v.value}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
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
