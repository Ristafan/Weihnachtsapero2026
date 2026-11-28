import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { familyLabel } from "../lib/format";
import { getSessionToken, setSessionToken } from "../lib/session";
import { FamilyBlock } from "../ui/FamilyBlock";
import { Screen, Title } from "../ui/Screen";

/**
 * `/` — placeholder player home until the real PlayerApp (tabs, overlays)
 * lands on day 2+. Without a session it asks the guest to scan their card.
 */
export function Home() {
  const [sessionToken] = useState(getSessionToken);
  const me = useQuery(api.players.me, sessionToken ? { sessionToken } : "skip");

  // A stale token (e.g. after a reset) is dropped so the welcome screen shows.
  useEffect(() => {
    if (sessionToken && me === null) setSessionToken(undefined);
  }, [sessionToken, me]);

  if (!sessionToken || me === null) {
    return (
      <Screen>
        <Title>Die Weihnachtsfamilien</Title>
        <p className="text-2xl">Scanne deine Karte, um mitzuspielen.</p>
      </Screen>
    );
  }
  if (me === undefined) {
    return (
      <Screen>
        <p className="text-xl">Wird geladen …</p>
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Hallo {me.name}!</Title>
      {me.family && (
        <FamilyBlock colorKey={me.family.colorKey}>
          <p className="text-3xl font-bold">{familyLabel(me.family.name)}</p>
        </FamilyBlock>
      )}
      {me.phase === "LOBBY" && <p className="text-xl">Das Spiel startet bald.</p>}
    </Screen>
  );
}
