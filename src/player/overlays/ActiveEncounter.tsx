import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { familyColor, paeckliKind, valueText } from "../../lib/format";
import { useRun } from "../../lib/useRun";
import { Animal } from "../../ui/Animal";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { PinIcon } from "../../ui/Icons";
import { Overlay } from "../../ui/Overlay";
import { GiftBox } from "../../ui/PaeckliBox";
import { Notice } from "../../ui/Section";
import type { Mine } from "../PlayerApp";

type Active = Extract<NonNullable<Mine["open"]>, { state: "ACTIVE" }>;
type Confirm = "lost" | "abort" | "sendBack" | null;

const ANSWER_MAX = 100;

/** Both phones: the unwrapped Päckli, send back (once), results, abort (§5.6). */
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
  const other = encounter.other;
  const args = { sessionToken, encounterId: encounter.encounterId };
  const isRed = p.color === "red";
  const answerMissing = p.requiresAnswer && !answer.trim();
  const closeAfter = async (fn: () => Promise<unknown>) => {
    await fn();
    setConfirm(null);
  };

  return (
    <Overlay label={p.title}>
      <div className="flex items-center gap-3">
        <GiftBox color={p.color} className="h-14 w-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white ${isRed ? "bg-paeckli-red" : "bg-paeckli-green"}`}>
              {paeckliKind(p.color)}
            </span>
            <span className="tabular text-sm font-semibold opacity-80">{valueText(p.color, p.value)}</span>
          </p>
          <p className="mt-1 truncate text-base">
            mit <strong>{other.name}</strong>
          </p>
        </div>
        <div className="flex h-14 w-14 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-pine-light">
          <Animal seed={other.playerId} sweater={familyColor(other.colorKey).hex} size={50} bust photoUrl={other.photoUrl} age={other.ageGroup} />
        </div>
      </div>

      {/* The unwrapped Päckli: a paper card, easy to read in dim light. */}
      <article className="rounded-[var(--radius-card)] bg-cream p-5 text-pine-deep shadow-[0_12px_30px_-12px_rgb(0_0_0/0.6)]" style={{ animation: "pop 0.4s ease-out" }}>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-pine/60">{p.topic}</p>
        <h2 className="mt-1 text-[1.9rem] font-extrabold leading-[1.05] tracking-tight">{p.title}</h2>
        <p className="mt-3 whitespace-pre-line text-xl leading-snug">{p.instructions}</p>
        {p.goal && <p className="mt-3 text-xl font-bold leading-snug">{p.goal}</p>}
        {p.requiresAnswer && (
          <p className="mt-3 text-lg leading-snug">
            Zum Abschliessen tippt ihr gemeinsam eure Antwort ein: {p.answerPrompt ?? "Eure Antwort"}
          </p>
        )}
        {p.photoUrl && (
          <img src={p.photoUrl} alt="Foto zum Päckli" className="mt-4 max-h-[55dvh] w-full rounded-xl bg-pine/10 object-contain" />
        )}
        {p.location && (
          <p className="mt-3 flex items-center gap-1.5 text-lg font-semibold">
            <PinIcon className="h-5 w-5" /> {p.location}
          </p>
        )}
        {p.material && <p className="mt-2 text-lg">Material: {p.material}</p>}
      </article>

      {p.requiresAnswer && (
        <label className="flex flex-col gap-2">
          <span className="eyebrow">{p.answerPrompt ?? "Eure Antwort"}</span>
          <input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={ANSWER_MAX}
            autoComplete="off"
            enterKeyHint="done"
            className="min-h-14 rounded-xl border-2 border-cream/25 bg-pine-light px-4 text-xl text-cream outline-none focus:border-gold"
          />
        </label>
      )}

      {error && <Notice tone="error">{error}</Notice>}
      {isRed && encounter.otherVotedAbort && !encounter.iVotedAbort && <Notice>{other.name} möchte abbrechen.</Notice>}

      <div className="mt-auto flex flex-col gap-3">
        {isRed ? (
          <>
            <Button onClick={() => setConfirm("lost")} disabled={pending || answerMissing}>
              Ich habe verloren
            </Button>
            {answerMissing && <p className="-mt-1 text-center text-sm opacity-75">Tragt zuerst eure Antwort ein.</p>}
          </>
        ) : (
          <>
            <Button
              onClick={() => run(() => greenResult({ ...args, success: true, answer: answer.trim() || undefined }))}
              pending={pending}
              disabled={answerMissing}
            >
              Geschafft
            </Button>
            {answerMissing && <p className="-mt-1 text-center text-sm opacity-75">Tragt zuerst eure Antwort ein.</p>}
            <Button variant="secondary" disabled={pending} onClick={() => run(() => greenResult({ ...args, success: false }))}>
              Nicht geschafft
            </Button>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          {!encounter.sentBack ? (
            <Button variant="ghost" className="px-2 text-base leading-tight" disabled={pending} onClick={() => setConfirm("sendBack")}>
              Passt gerade nicht
            </Button>
          ) : (
            <span />
          )}
          {isRed && encounter.iVotedAbort ? (
            <Button variant="ghost" className="text-base" disabled={pending} onClick={() => run(() => withdrawAbort(args))}>
              Doch weiterspielen
            </Button>
          ) : (
            <Button variant="ghost" className="text-base" disabled={pending} onClick={() => setConfirm("abort")}>
              Abbrechen
            </Button>
          )}
        </div>
        {isRed && encounter.iVotedAbort && <p className="text-center text-sm opacity-75">Warte, bis {other.name} auch abbricht …</p>}
      </div>

      {confirm === "lost" && (
        <ConfirmDialog
          title="Hast du wirklich verloren?"
          confirmLabel="Ja, ich habe verloren"
          pending={pending}
          onConfirm={() => closeAfter(() => run(() => iLost({ ...args, answer: answer.trim() || undefined })))}
          onCancel={() => setConfirm(null)}
        >
          <p>
            {other.name} bekommt {p.value} {p.value === 1 ? "Punkt" : "Punkte"}, deine Familie verliert {p.value}.
          </p>
        </ConfirmDialog>
      )}
      {confirm === "abort" && (
        <ConfirmDialog
          title={isRed ? "Duell abbrechen?" : "Challenge abbrechen?"}
          confirmLabel="Ja, abbrechen"
          pending={pending}
          onConfirm={() => closeAfter(() => run(() => abort(args)))}
          onCancel={() => setConfirm(null)}
        >
          <p>{isRed ? `Das Duell endet erst, wenn auch ${other.name} abbricht.` : "Es zählt nicht, niemand bekommt Punkte."}</p>
        </ConfirmDialog>
      )}
      {confirm === "sendBack" && (
        <ConfirmDialog
          title="Anderes Päckli nehmen?"
          confirmLabel="Ja, anderes Päckli"
          pending={pending}
          onConfirm={() => closeAfter(() => run(() => sendBack(args)))}
          onCancel={() => setConfirm(null)}
        >
          <p>Ihr bekommt eines mit gleicher Farbe und gleichem Wert. Das geht nur einmal.</p>
        </ConfirmDialog>
      )}
    </Overlay>
  );
}
