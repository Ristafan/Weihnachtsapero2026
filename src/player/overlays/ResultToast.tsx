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
  const msg = message(ended);
  if (!msg || dismissed === ended.encounterId || now - ended.endedAt > TOAST_MS) return null;

  return (
    <button
      role="status"
      onClick={() => setDismissed(ended.encounterId)}
      className={`fixed inset-x-4 z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-left shadow-2xl ${
        msg.good ? "bg-gold text-pine-deep" : "bg-cream text-pine-deep"
      }`}
      style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom, 0px))", animation: "pop 0.35s ease-out" }}
    >
      <GiftBox color={ended.color} className="h-11 w-11 shrink-0" />
      <span className="flex-1">
        <span className="font-display block text-lg font-bold leading-tight">{msg.title}</span>
        <span className="text-sm opacity-70">Tippen zum Schliessen</span>
      </span>
    </button>
  );
}
