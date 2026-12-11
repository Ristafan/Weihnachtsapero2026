import { useState } from "react";
import { useServerNow } from "../../lib/clock";
import { GiftBox } from "../../ui/PaeckliBox";
import type { Mine } from "../PlayerApp";

const TOAST_MS = 6_000;

type Ended = NonNullable<Mine["lastEnded"]>;

/** What happened to the last encounter, from this player's point of view (§7). */
function message(ended: Ended): { title: string; good: boolean } | null {
  const name = ended.otherName;
  switch (ended.state) {
    case "DECLINED":
      return ended.role === "challenger" ? { title: `${name} hat abgelehnt.`, good: false } : null;
    case "CANCELLED":
      return ended.role === "target" ? { title: `${name} hat die Anfrage zurückgezogen.`, good: false } : null;
    case "EXPIRED":
      return {
        title: ended.role === "challenger" ? `${name} hat nicht rechtzeitig geantwortet.` : `Die Anfrage von ${name} ist abgelaufen.`,
        good: false,
      };
    case "ABORTED":
      return { title: "Abgebrochen. Es zählt nicht.", good: false };
    case "COMPLETED":
      if (ended.color === "red") {
        return ended.iWon
          ? { title: `Duell gewonnen! +${ended.value} für dich.`, good: true }
          : { title: "Duell verloren. Deine Punkte bleiben.", good: false };
      }
      return ended.result === "success"
        ? { title: `Geschafft! +${ended.value} für euch beide.`, good: true }
        : { title: "Nicht geschafft. Nächstes Mal!", good: false };
    default:
      return null;
  }
}

export function ResultToast({ ended }: { ended: Ended }) {
  const now = useServerNow(500);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const msg = message(ended);
  // With a solution the toast stays until closed, so nobody misses "Lösung zeigen".
  const solution = ended.state === "COMPLETED" ? ended.solution : null;
  if (!msg || dismissed === ended.encounterId || (!solution && now - ended.endedAt > TOAST_MS)) return null;
  const close = () => setDismissed(ended.encounterId);

  return (
    <div
      role="status"
      className={`fixed inset-x-4 z-30 mx-auto flex max-w-md flex-col gap-3 rounded-2xl px-4 py-3 text-left shadow-2xl ${
        msg.good ? "bg-gold text-pine-deep" : "bg-cream text-pine-deep"
      }`}
      style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom, 0px))", animation: "pop 0.35s ease-out" }}
    >
      <button onClick={close} className="flex min-h-12 items-center gap-3 text-left">
        <GiftBox color={ended.color} className="h-11 w-11 shrink-0" />
        <span className="flex-1">
          <span className="font-display block text-lg font-bold leading-tight">{msg.title}</span>
          <span className="text-sm opacity-70">Tippen zum Schliessen</span>
        </span>
      </button>
      {solution &&
        (revealed === ended.encounterId ? (
          <p className="rounded-xl bg-pine-deep/10 px-3 py-2">
            <span className="block text-sm font-bold uppercase tracking-wider opacity-70">Lösung</span>
            <span className="font-display block text-3xl font-extrabold leading-tight">{solution}</span>
          </p>
        ) : (
          <button
            onClick={() => setRevealed(ended.encounterId)}
            className="min-h-12 rounded-xl border-2 border-pine-deep/40 px-4 text-lg font-bold"
          >
            Lösung zeigen
          </button>
        ))}
    </div>
  );
}
