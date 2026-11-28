import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { formatRemaining, useClockSync, useServerNow } from "../lib/clock";
import { familyColor, familyLabel } from "../lib/format";
import { HatIcon } from "../ui/HatIcon";
import { FinaleReveal } from "./FinaleReveal";

export type TvState = FunctionReturnType<typeof api.tv.state>;

const HAT_HIGHLIGHT_MS = 5_000;

/**
 * `/tv` (FR-37, §10.7): 16:9, readable from ~3 m, no interaction needed after
 * load. Never receives points before FINISHED (the query omits them).
 */
export function TvScreen() {
  useClockSync();
  useWakeLock();
  const state = useQuery(api.tv.state);
  const now = useServerNow(500);

  return (
    <div
      className="flex h-dvh w-full flex-col overflow-hidden bg-pine text-cream"
      style={{ fontSize: "clamp(32px, 3.4vh, 72px)" }}
    >
      <FullscreenHint />
      {!state ? (
        <p className="m-auto">Verbindung wird hergestellt …</p>
      ) : state.phase === "FINISHED" && state.finale ? (
        <FinaleReveal finale={state.finale} />
      ) : (
        <Board state={state} now={now} />
      )}
      {state?.hat && state.hat.changedAt && now - state.hat.changedAt < HAT_HIGHLIGHT_MS && (
        <HatHighlight name={state.hat.name} />
      )}
    </div>
  );
}

function Board({ state, now }: { state: TvState; now: number }) {
  return (
    <>
      <header className="flex items-center justify-between gap-[1em] px-[1.2em] py-[0.6em]">
        <h1 className="font-serif text-[1.6em] font-bold text-gold">Die Weihnachtsfamilien</h1>
        <PhaseLine state={state} now={now} />
      </header>

      {state.phase === "LOBBY" ? (
        <div className="m-auto max-w-[80%] text-center">
          <p className="text-[1.8em] font-bold">Willkommen!</p>
          <p className="mt-[0.6em] text-[1.2em]">Scanne deine Karte mit der Handykamera und mach mit.</p>
          <p className="mt-[0.4em]">Das Spiel startet bald.</p>
        </div>
      ) : state.phase === "FAMILIENRUNDE" ? (
        <div className="m-auto text-center">
          <p className="text-[2.6em] font-bold text-gold">Familienrunde läuft</p>
        </div>
      ) : (
        <main className="grid min-h-0 flex-1 grid-cols-[3fr_2fr] gap-[1em] px-[1.2em]">
          <section className="min-h-0">
            <h2 className="mb-[0.3em] text-[0.9em] uppercase tracking-wider text-gold">Familien</h2>
            <ol className="flex flex-col gap-[0.25em]">
              {state.familyRanking.map((f) => (
                <li key={f.familyId} className="flex items-center gap-[0.6em] rounded-[0.4em] bg-pine-light px-[0.6em] py-[0.25em]">
                  <span className="w-[1.6em] text-right font-bold">{f.place}.</span>
                  <span className="h-[1em] w-[1em] shrink-0 rounded-full" style={{ backgroundColor: familyColor(f.colorKey).hex }} />
                  <span className="truncate text-[1.15em] font-bold">{familyLabel(f.name)}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="min-h-0">
            <h2 className="mb-[0.3em] text-[0.9em] uppercase tracking-wider text-gold">Top 5</h2>
            {state.topPlayers.length === 0 ? (
              <p className="opacity-70">Noch keine Punkte.</p>
            ) : (
              <ol className="flex flex-col gap-[0.2em]">
                {state.topPlayers.map((p) => (
                  <li key={p.playerId} className="flex items-center gap-[0.5em]">
                    <span className="w-[1.6em] text-right font-bold">{p.place}.</span>
                    <span className="h-[0.7em] w-[0.7em] shrink-0 rounded-full" style={{ backgroundColor: familyColor(p.colorKey).hex }} />
                    <span className="truncate">{p.name}</span>
                    {p.hasHat && <HatIcon className="h-[1.1em] w-auto shrink-0" />}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </main>
      )}

      <footer className="px-[1.2em] pb-[0.8em] pt-[0.4em]">
        <ul className="flex flex-col gap-[0.15em] text-[0.8em]">
          {state.feed.map((f, i) => (
            <li key={f.feedId} className={`truncate ${i === 0 ? "font-bold" : "opacity-80"} animate-[fadein_0.6s_ease-out]`}>
              {f.text}
            </li>
          ))}
        </ul>
      </footer>
    </>
  );
}

function PhaseLine({ state, now }: { state: TvState; now: number }) {
  if (state.phase === "COUNTDOWN" && state.countdownEndsAt) {
    return (
      <p className="rounded-[0.4em] bg-gold px-[0.6em] py-[0.15em] text-[1.2em] font-bold text-pine">
        Familienrunde in {formatRemaining(state.countdownEndsAt - now)}
      </p>
    );
  }
  return null;
}

function HatHighlight({ name }: { name: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-pine/85">
      <div className="flex flex-col items-center gap-[0.4em] rounded-[0.6em] bg-cream px-[1.5em] py-[1em] text-pine shadow-2xl">
        <HatIcon className="h-[3em] w-auto" />
        <p className="text-[1.6em] font-bold">Die Weihnachtsmütze wandert zu {name}!</p>
      </div>
    </div>
  );
}

/** Keeps the TV awake (Screen Wake Lock API), re-requested when visible again. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if (document.visibilityState === "visible" && "wakeLock" in navigator) {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Not supported or denied: the TV settings have to keep the screen on.
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}

/** One tap to go fullscreen on first load; hidden afterwards. */
function FullscreenHint() {
  const [hidden, setHidden] = useState(false);
  if (hidden || document.fullscreenElement) return null;
  return (
    <button
      onClick={() => {
        void document.documentElement.requestFullscreen?.().catch(() => undefined);
        setHidden(true);
      }}
      className="fixed right-[0.5em] top-[0.5em] z-40 rounded-[0.3em] bg-pine-light px-[0.5em] py-[0.2em] text-[0.5em] opacity-60"
    >
      Vollbild
    </button>
  );
}
