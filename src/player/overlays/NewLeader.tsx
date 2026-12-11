import { useEffect, useState } from "react";
import { useServerNow } from "../../lib/clock";
import { familyColor } from "../../lib/format";
import { Animal } from "../../ui/Animal";
import { Button } from "../../ui/Button";
import type { Me } from "../PlayerApp";

/** Only a fresh change pops up; a later login on another phone doesn't. */
const FRESH_MS = 5 * 60_000;
const AUTO_CLOSE_MS = 8_000;
const seenKey = (playerId: string) => `wf.leaderSeen.${playerId}`;

/**
 * FR-36a: "Du bist neu in Führung!" once per hat change, when this player
 * becomes the leader (usually right after a challenge). Remembered per phone.
 */
export function NewLeader({ me }: { me: Me }) {
  const now = useServerNow(1000);
  const since = me.leaderSince;
  const [seen, setSeen] = useState(() => localStorage.getItem(seenKey(me.playerId)));
  const show = me.isLeader && since !== null && seen !== String(since) && now - since < FRESH_MS;

  const close = () => {
    if (since === null) return;
    localStorage.setItem(seenKey(me.playerId), String(since));
    setSeen(String(since));
  };

  useEffect(() => {
    if (!show || since === null) return;
    const id = setTimeout(() => {
      localStorage.setItem(seenKey(me.playerId), String(since));
      setSeen(String(since));
    }, AUTO_CLOSE_MS);
    return () => clearTimeout(id);
  }, [show, since, me.playerId]);

  if (!show) return null;
  const sweater = me.family ? familyColor(me.family.colorKey).hex : "#2F6FDB";

  return (
    <div role="dialog" aria-modal="true" aria-label="Neu in Führung" className="fixed inset-0 z-50 flex items-center justify-center bg-pine-deep/75 px-6">
      <div
        className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-gold px-6 pb-6 pt-5 text-center text-pine-deep shadow-2xl"
        style={{ animation: "pop 0.45s ease-out" }}
      >
        <div style={{ animation: "bob 3s ease-in-out 0.5s infinite" }}>
          <Animal seed={me.playerId} sweater={sweater} size={110} photoUrl={me.photoUrl} age={me.ageGroup} hat title="Du mit der Weihnachtsmütze" />
        </div>
        <p className="font-display text-[2rem] font-extrabold leading-tight tracking-tight">Du bist neu in Führung!</p>
        <p className="text-lg leading-snug">Niemand hat mehr Punkte als du. Die Weihnachtsmütze gehört jetzt dir.</p>
        <Button variant="secondary" onClick={close}>
          Weiter
        </Button>
      </div>
    </div>
  );
}
