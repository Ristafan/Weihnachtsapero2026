import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { useClockSync } from "../lib/clock";
import { getSessionToken, setSessionToken } from "../lib/session";
import { PhaseBanner } from "../ui/PhaseBanner";
import { Screen, Title } from "../ui/Screen";
import { ChallengeTab } from "./ChallengeTab";
import { FamilyTab } from "./FamilyTab";
import { ActiveEncounter } from "./overlays/ActiveEncounter";
import { IncomingRequest } from "./overlays/IncomingRequest";
import { ResultToast } from "./overlays/ResultToast";
import { WaitingForTarget } from "./overlays/WaitingForTarget";

export type Mine = NonNullable<FunctionReturnType<typeof api.encounters.mine>>;
type Tab = "family" | "challenge";

/** `/` — the player app (§10.3). Without a session: "Scanne deine Karte". */
export function PlayerApp() {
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
  if (me.status === "gone") {
    return (
      <Screen>
        <Title>Tschüss, {me.name}!</Title>
        <p className="text-xl">Danke fürs Mitspielen. Deine Punkte bleiben bei deiner Familie.</p>
        <p className="text-xl">Doch noch da? Scanne einfach wieder deine Karte.</p>
      </Screen>
    );
  }
  return <LoggedIn sessionToken={sessionToken} me={me} />;
}

type Me = NonNullable<FunctionReturnType<typeof api.players.me>>;

function LoggedIn({ sessionToken, me }: { sessionToken: string; me: Me }) {
  useClockSync();
  const [tab, setTab] = useState<Tab>("family");
  const mine = useQuery(api.encounters.mine, { sessionToken });
  const open = mine?.open ?? null;

  // Overlay priority (§10.3): active > incoming > waiting > toast.
  let overlay = null;
  if (open?.state === "ACTIVE") overlay = <ActiveEncounter sessionToken={sessionToken} encounter={open} />;
  else if (open?.state === "PENDING" && open.role === "target")
    overlay = <IncomingRequest sessionToken={sessionToken} encounter={open} />;
  else if (open?.state === "PENDING" && open.role === "challenger")
    overlay = <WaitingForTarget sessionToken={sessionToken} encounter={open} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <PhaseBanner />
      <div className="flex-1 pb-24">
        {tab === "family" ? <FamilyTab sessionToken={sessionToken} me={me} /> : <ChallengeTab sessionToken={sessionToken} />}
      </div>
      {!overlay && mine?.lastEnded && <ResultToast ended={mine.lastEnded} />}
      {overlay}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-cream/20 bg-pine"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <TabButton active={tab === "family"} onClick={() => setTab("family")}>
          Meine Familie
        </TabButton>
        <TabButton active={tab === "challenge"} onClick={() => setTab("challenge")}>
          Herausfordern
        </TabButton>
      </nav>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`h-16 text-lg font-bold ${active ? "border-t-4 border-gold text-gold" : "border-t-4 border-transparent text-cream/80"}`}
    >
      {children}
    </button>
  );
}
