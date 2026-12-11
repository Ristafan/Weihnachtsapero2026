import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { useClockSync } from "../lib/clock";
import { familyColor, familyLabel } from "../lib/format";
import { getSessionToken, setSessionToken } from "../lib/session";
import { Animal } from "../ui/Animal";
import { Button } from "../ui/Button";
import { HomeIcon, SwordsIcon } from "../ui/Icons";
import { PhaseBanner } from "../ui/PhaseBanner";
import { Brand, Screen, Title } from "../ui/Screen";
import { ChallengeTab } from "./ChallengeTab";
import { FamilyTab } from "./FamilyTab";
import { ActiveEncounter } from "./overlays/ActiveEncounter";
import { IncomingRequest } from "./overlays/IncomingRequest";
import { NewLeader } from "./overlays/NewLeader";
import { ResultToast } from "./overlays/ResultToast";
import { WaitingForTarget } from "./overlays/WaitingForTarget";
import { PhotoSheet } from "./PhotoSheet";
import { FinalScreen } from "./final/FinalScreen";

export type Mine = NonNullable<FunctionReturnType<typeof api.encounters.mine>>;
export type Me = NonNullable<FunctionReturnType<typeof api.players.me>>;
export type Tab = "family" | "challenge";

/** `/` — the player app (§10.3). Without a session: "Scanne deine Karte". */
export function PlayerApp() {
  const [sessionToken] = useState(getSessionToken);
  const me = useQuery(api.players.me, sessionToken ? { sessionToken } : "skip");

  // A stale token (e.g. after a reset) is dropped so the welcome screen shows.
  useEffect(() => {
    if (sessionToken && me === null) setSessionToken(undefined);
  }, [sessionToken, me]);

  if (!sessionToken || me === null) return <ScanCard />;
  if (me === undefined) {
    return (
      <Screen>
        <p className="m-auto text-xl opacity-80">Wird geladen …</p>
      </Screen>
    );
  }
  if (me.status === "gone") {
    return (
      <Screen>
        <Brand />
        <div className="my-auto flex flex-col gap-4">
          <Title>Tschüss, {me.name}!</Title>
          <p className="text-xl">Danke fürs Mitspielen. Deine Punkte bleiben bei deiner Familie.</p>
          <p className="text-xl opacity-80">Doch noch da? Scanne einfach wieder deine Karte.</p>
        </div>
      </Screen>
    );
  }
  return <LoggedIn sessionToken={sessionToken} me={me} />;
}

function ScanCard() {
  return (
    <Screen>
      <Brand />
      <div className="my-auto flex flex-col items-start gap-4">
        <img src="/icon.svg" alt="" className="h-20 w-20 rounded-2xl shadow-lg" />
        <Title>Scanne deine Karte, um mitzuspielen.</Title>
        <p className="text-xl opacity-80">Öffne die Kamera und halte sie auf den QR-Code deiner Karte.</p>
      </div>
    </Screen>
  );
}

function LoggedIn({ sessionToken, me }: { sessionToken: string; me: Me }) {
  useClockSync();
  const [tab, setTab] = useState<Tab>("family");
  const [photoOpen, setPhotoOpen] = useState(false);
  const mine = useQuery(api.encounters.mine, { sessionToken });
  const open = mine?.open ?? null;
  // FR-59: once the TV shows the analytics, the phone shows the personal Rückblick.
  const wrapped = useQuery(api.wrapped.mine, { sessionToken });
  const [inGame, setInGame] = useState(false);

  // Overlay priority (§10.3): active > incoming > waiting > toast.
  let overlay = null;
  if (open?.state === "ACTIVE") overlay = <ActiveEncounter sessionToken={sessionToken} encounter={open} />;
  else if (open?.state === "PENDING" && open.role === "target")
    overlay = <IncomingRequest sessionToken={sessionToken} encounter={open} />;
  else if (open?.state === "PENDING" && open.role === "challenger")
    overlay = <WaitingForTarget sessionToken={sessionToken} encounter={open} />;

  if (wrapped && !inGame && !overlay) {
    return (
      <FinalScreen
        sessionToken={sessionToken}
        playerId={me.playerId}
        photoUrl={me.photoUrl}
        wrapped={wrapped}
        onBack={() => setInGame(true)}
      />
    );
  }

  return (
    <PlayerShell me={me} tab={tab} onTab={setTab} onAvatar={() => setPhotoOpen(true)}>
      {wrapped && (
        <div className="mx-auto w-full max-w-md px-4 pt-4">
          <Button onClick={() => setInGame(false)}>Zu deinem Rückblick</Button>
        </div>
      )}
      {tab === "family" ? <FamilyTab sessionToken={sessionToken} me={me} /> : <ChallengeTab sessionToken={sessionToken} me={me} />}
      {!overlay && mine?.lastEnded && <ResultToast ended={mine.lastEnded} />}
      {overlay}
      {!overlay && <NewLeader me={me} />}
      {photoOpen && !overlay && (
        <PhotoSheet
          sessionToken={sessionToken}
          playerId={me.playerId}
          photoUrl={me.photoUrl}
          age={me.ageGroup}
          sweater={me.family ? familyColor(me.family.colorKey).hex : "#2F6FDB"}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </PlayerShell>
  );
}

/** Top bar + content + bottom tab bar. Presentational, so the dev preview can render it. */
export function PlayerShell({
  me,
  tab,
  onTab,
  onAvatar,
  children,
}: {
  me: Me;
  tab: Tab;
  onTab: (t: Tab) => void;
  /** Opens the photo sheet (FR-57). */
  onAvatar?: () => void;
  children: ReactNode;
}) {
  const color = me.family ? familyColor(me.family.colorKey) : null;
  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="sticky top-0 z-30 border-b border-cream/10 bg-pine-deep/85 backdrop-blur"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 py-2">
          <button
            onClick={onAvatar}
            aria-label={me.photoUrl ? "Dein Foto ändern" : "Foto hinzufügen"}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left active:bg-cream/5"
          >
            <span className="relative flex h-11 w-11 shrink-0 items-end justify-center overflow-hidden rounded-full bg-pine-light ring-2" style={{ ["--tw-ring-color" as string]: color?.hex }}>
              <Animal seed={me.playerId} sweater={color?.hex ?? "#2F6FDB"} size={40} bust photoUrl={me.photoUrl} age={me.ageGroup} />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="font-display block truncate text-lg font-bold">{me.name}</span>
              <span className="block truncate text-sm opacity-75">
                {me.photoUrl ? (me.family ? familyLabel(me.family.name) : "") : "Tippen für dein Foto"}
              </span>
            </span>
          </button>
          <div className="rounded-full bg-cream/10 px-3 py-1 text-right leading-tight">
            <p className="font-display tabular text-lg font-bold">{me.points}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">Punkte</p>
          </div>
        </div>
        <PhaseBanner />
      </header>

      <div className="flex-1 pb-28">{children}</div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-cream/10 bg-pine-deep/90 backdrop-blur"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2 px-4 py-2">
          <TabButton active={tab === "family"} onClick={() => onTab("family")} icon={<HomeIcon />}>
            Meine Familie
          </TabButton>
          <TabButton active={tab === "challenge"} onClick={() => onTab("challenge")} icon={<SwordsIcon />}>
            Herausfordern
          </TabButton>
        </div>
      </nav>
    </div>
  );
}

function TabButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: string }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex h-14 items-center justify-center gap-2 rounded-xl text-base font-bold transition ${
        active ? "bg-gold text-pine-deep" : "text-cream/75 active:bg-cream/10"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
