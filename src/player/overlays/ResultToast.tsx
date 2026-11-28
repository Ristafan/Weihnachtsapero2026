import { useState } from "react";
import { useServerNow } from "../../lib/clock";
import type { Mine } from "../PlayerApp";

const TOAST_MS = 6_000;

/** Tells a player what happened to a request the other side ended (§7, last bullet). */
function message(ended: NonNullable<Mine["lastEnded"]>): string | null {
  const name = ended.otherName;
  switch (ended.state) {
    case "DECLINED":
      return ended.role === "challenger" ? `${name} hat abgelehnt.` : null;
    case "CANCELLED":
      return ended.role === "target" ? `${name} hat die Anfrage zurückgezogen.` : null;
    case "EXPIRED":
      return ended.role === "challenger"
        ? `${name} hat nicht rechtzeitig geantwortet.`
        : `Die Anfrage von ${name} ist abgelaufen.`;
    case "ABORTED":
      return "Abgebrochen. Es zählt nicht.";
    case "COMPLETED":
      if (ended.color === "red") {
        return ended.iWon ? `Duell gewonnen! +${ended.value} für dich.` : "Duell verloren. Deine Punkte bleiben.";
      }
      return ended.result === "success" ? `Geschafft! +${ended.value} für euch beide.` : "Nicht geschafft. Nächstes Mal!";
    default:
      return null;
  }
}

export function ResultToast({ ended }: { ended: NonNullable<Mine["lastEnded"]> }) {
  const now = useServerNow(500);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const text = message(ended);
  if (!text || dismissed === ended.encounterId || now - ended.endedAt > TOAST_MS) return null;

  return (
    <button
      role="status"
      onClick={() => setDismissed(ended.encounterId)}
      className="fixed inset-x-4 z-30 rounded-2xl bg-cream px-5 py-4 text-left text-xl font-bold text-pine shadow-lg"
      style={{ bottom: "calc(5rem + env(safe-area-inset-bottom, 0px))" }}
    >
      {text}
      <span className="mt-1 block text-base font-normal">Tippen zum Schliessen</span>
    </button>
  );
}
