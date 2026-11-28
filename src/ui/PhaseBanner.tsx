import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatRemaining, useServerNow } from "../lib/clock";

/** FR-17 phase banner. Nothing is shown while RUNNING. */
export function PhaseBanner() {
  const status = useQuery(api.game.status);
  if (!status || status.phase === "RUNNING") return null;
  return (
    <div
      role="status"
      className="sticky z-30 bg-gold px-5 py-3 text-center text-lg font-bold text-pine"
      style={{ top: "env(safe-area-inset-top, 0px)" }}
    >
      {status.phase === "LOBBY" && "Das Spiel startet bald"}
      {status.phase === "COUNTDOWN" && <Countdown endsAt={status.countdownEndsAt} />}
      {status.phase === "FAMILIENRUNDE" && "Familienrunde läuft"}
      {status.phase === "FINISHED" && "Danke fürs Mitspielen!"}
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number | null }) {
  const now = useServerNow();
  return <>Familienrunde in {endsAt ? formatRemaining(endsAt - now) : "–"} – keine neuen Herausforderungen</>;
}
