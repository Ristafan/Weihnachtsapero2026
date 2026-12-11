import { useQuery } from "convex/react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import { familyColor, familyPhrase } from "../lib/format";
import { getSessionToken } from "../lib/session";
import { PhotoSheet } from "../player/PhotoSheet";
import { Animal } from "../ui/Animal";
import { Button } from "../ui/Button";
import type { Registered } from "./Register";

/** FR-9: full-width block in the family color, plus "this is you" and the optional photo (FR-57). */
export function Confirmation({ registered }: { registered: Registered }) {
  const navigate = useNavigate();
  const color = familyColor(registered.family.colorKey);
  const [sessionToken] = useState(getSessionToken);
  const me = useQuery(api.players.me, sessionToken ? { sessionToken } : "skip");
  const [photoOpen, setPhotoOpen] = useState(false);
  const photoUrl = me?.photoUrl ?? null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <section
        className="relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-[var(--radius-card)] px-6 py-7 text-center"
        style={{
          backgroundColor: color.hex,
          color: color.fg,
          backgroundImage: "linear-gradient(160deg, rgb(255 255 255 / 0.22), transparent 50%, rgb(0 0 0 / 0.15))",
        }}
      >
        <p className="text-sm font-bold uppercase tracking-[0.16em] opacity-80">Hallo {registered.playerName}!</p>
        <p className="font-display mt-2 text-[2.4rem] font-extrabold leading-[1.02] tracking-tight">Du bist in {familyPhrase(registered.family.name)}</p>
        <div className="my-5" style={{ animation: "pop 0.6s ease-out both, bob 3s ease-in-out 0.6s infinite" }}>
          <Animal seed={registered.playerId} sweater={color.hex} size={124} title="Das bist du" photoUrl={photoUrl} age={me?.ageGroup} />
        </div>
        <p className="text-sm font-semibold opacity-80">Das bist du in der Familie.</p>
        {sessionToken && (
          <button
            onClick={() => setPhotoOpen(true)}
            className="mt-3 min-h-12 rounded-full px-4 text-base font-bold ring-1 ring-inset ring-current/50"
          >
            {photoUrl ? "Foto ändern" : "Foto hinzufügen (freiwillig)"}
          </button>
        )}
      </section>
      <div className="card flex items-center gap-3 p-4">
        <span className="h-10 w-3 shrink-0 rounded-full shadow-[0_0_14px_2px_currentColor]" style={{ backgroundColor: color.hex, color: color.hex }} />
        <p className="text-xl font-semibold leading-snug">Nimm dir ein Leuchtband in {color.name}.</p>
      </div>
      <Button onClick={() => navigate("/", { replace: true })}>Los geht's</Button>
      {photoOpen && sessionToken && (
        <PhotoSheet
          sessionToken={sessionToken}
          playerId={registered.playerId}
          photoUrl={photoUrl}
          age={me?.ageGroup}
          sweater={color.hex}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </div>
  );
}
