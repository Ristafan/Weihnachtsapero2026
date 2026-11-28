import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatRemaining, useServerNow } from "../lib/clock";

/** FR-17 phase banner (inside the sticky header). Nothing is shown while RUNNING. */
export function PhaseBanner() {
  const status = useQuery(api.game.status);
  if (!status || status.phase === "RUNNING") return null;
  return (
    <div role="status" className="bg-gold px-4 py-2 text-center text-base font-bold text-pine-deep">
      {status.phase === "LOBBY" && "Das Spiel startet bald"}
      {status.phase === "COUNTDOWN" && <Countdown endsAt={status.countdownEndsAt} />}
      {status.phase === "FAMILIENRUNDE" && "Familienrunde läuft"}
      {status.phase === "FINISHED" && "Danke fürs Mitspielen!"}
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number | null }) {
  const now = useServerNow();
  return (
    <>
      Familienrunde in <span className="tabular">{endsAt ? formatRemaining(endsAt - now) : "–"}</span> – keine neuen
      Herausforderungen
    </>
  );
}
