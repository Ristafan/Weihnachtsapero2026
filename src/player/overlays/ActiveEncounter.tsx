import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { paeckliKind, valueText } from "../../lib/format";
import { useRun } from "../../lib/useRun";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { Overlay } from "../../ui/Overlay";
import { PaeckliBox } from "../../ui/PaeckliBox";
import type { Mine } from "../PlayerApp";

type Active = Extract<NonNullable<Mine["open"]>, { state: "ACTIVE" }>;
type Confirm = "lost" | "abort" | "sendBack" | null;

const ANSWER_MAX = 60;

/** Both phones: unwrapped Päckli, send back (once), results, abort (§5.6). */
export function ActiveEncounter({ sessionToken, encounter }: { sessionToken: string; encounter: Active }) {
  const sendBack = useMutation(api.encounters.sendBack);
  const greenResult = useMutation(api.encounters.greenResult);
  const iLost = useMutation(api.encounters.iLost);
  const abort = useMutation(api.encounters.abort);
  const withdrawAbort = useMutation(api.encounters.withdrawAbort);
  const { run, pending, error } = useRun();
  const [answer, setAnswer] = useState("");
  const [confirm, setConfirm] = useState<Confirm>(null);

  const p = encounter.paeckli;
  const other = encounter.other.name;
  const args = { sessionToken, encounterId: encounter.encounterId };
  const isRed = p.color === "red";
  const answerMissing = p.requiresAnswer && !answer.trim();

  const confirmAnd = async (fn: () => Promise<{ ok: boolean } | null>) => {
    await fn();
    setConfirm(null);
  };

  if (confirm === "lost") {
    return (
      <ConfirmDialog
        title="Hast du wirklich verloren?"
        confirmLabel="Ja, ich habe verloren"
        pending={pending}
        onConfirm={() => confirmAnd(() => run(() => iLost(args)))}
        onCancel={() => setConfirm(null)}
      >
        <p className="text-xl">
          {other} bekommt {p.value} {p.value === 1 ? "Punkt" : "Punkte"}, deine Familie verliert {p.value}.
        </p>
      </ConfirmDialog>
    );
  }
  if (confirm === "abort") {
    return (
      <ConfirmDialog
        title={isRed ? "Duell abbrechen?" : "Challenge abbrechen?"}
        confirmLabel="Ja, abbrechen"
        pending={pending}
        onConfirm={() => confirmAnd(() => run(() => abort(args)))}
        onCancel={() => setConfirm(null)}
      >
        <p className="text-xl">
          {isRed ? `Das Duell endet erst, wenn auch ${other} abbricht.` : "Es zählt nicht, niemand bekommt Punkte."}
        </p>
      </ConfirmDialog>
    );
  }
  if (confirm === "sendBack") {
    return (
      <ConfirmDialog
        title="Anderes Päckli nehmen?"
        confirmLabel="Ja, anderes Päckli"
        pending={pending}
        onConfirm={() => confirmAnd(() => run(() => sendBack(args)))}
        onCancel={() => setConfirm(null)}
      >
        <p className="text-xl">Das geht nur einmal pro Herausforderung.</p>
      </ConfirmDialog>
    );
  }

  return (
    <Overlay label={p.title}>
      <p className="text-lg">
        {paeckliKind(p.color)} mit <strong>{other}</strong> · {valueText(p.color, p.value)}
      </p>
      <PaeckliBox paeckli={p} size="lg" />
      <h2 className="text-3xl font-bold leading-tight text-gold">{p.title}</h2>
      <p className="whitespace-pre-line text-xl">{p.instructions}</p>
      {p.location && <p className="text-lg">Ort: {p.location}</p>}

      {!isRed && p.requiresAnswer && (
        <label className="flex flex-col gap-2">
          <span className="font-semibold">{p.answerPrompt ?? "Eure Antwort"}</span>
          <input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={ANSWER_MAX}
            autoComplete="off"
            enterKeyHint="done"
            className="min-h-14 rounded-2xl border-2 border-cream/40 bg-pine-light px-4 text-xl text-cream outline-none focus:border-gold"
          />
        </label>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-cream px-4 py-3 text-lg font-semibold text-pine">
          {error}
        </p>
      )}
      {isRed && encounter.otherVotedAbort && !encounter.iVotedAbort && (
        <p className="rounded-2xl bg-cream px-4 py-3 text-lg font-semibold text-pine">{other} möchte abbrechen.</p>
      )}

      <div className="mt-auto flex flex-col gap-3">
        {isRed ? (
          <Button onClick={() => setConfirm("lost")} disabled={pending}>
            Ich habe verloren
          </Button>
        ) : (
          <>
            <Button
              onClick={() => run(() => greenResult({ ...args, success: true, answer: answer.trim() || undefined }))}
              pending={pending}
              disabled={answerMissing}
            >
              Geschafft
            </Button>
            {answerMissing && <p className="text-base">Tragt zuerst eure Antwort ein.</p>}
            <Button variant="secondary" disabled={pending} onClick={() => run(() => greenResult({ ...args, success: false }))}>
              Nicht geschafft
            </Button>
          </>
        )}
        {!encounter.sentBack && (
          <Button variant="ghost" disabled={pending} onClick={() => setConfirm("sendBack")}>
            Passt gerade nicht
          </Button>
        )}
        {isRed && encounter.iVotedAbort ? (
          <>
            <p className="text-lg">Warte, bis {other} auch abbricht …</p>
            <Button variant="ghost" disabled={pending} onClick={() => run(() => withdrawAbort(args))}>
              Doch weiterspielen
            </Button>
          </>
        ) : (
          <Button variant="ghost" disabled={pending} onClick={() => setConfirm("abort")}>
            Abbrechen
          </Button>
        )}
      </div>
    </Overlay>
  );
}
