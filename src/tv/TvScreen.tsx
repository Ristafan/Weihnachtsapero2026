import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { formatRemaining, useClockSync, useServerNow } from "../lib/clock";
import { familyColor, familyLabel } from "../lib/format";
import { Animal } from "../ui/Animal";
import { FamilyPhoto } from "../ui/FamilyPhoto";
import { HatIcon } from "../ui/HatIcon";
import type { AnalyticsData } from "../admin/AnalyticsPanel";
import { FinaleReveal } from "./FinaleReveal";
import { useFlip } from "./useFlip";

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
  const analytics = useQuery(api.analytics.tv, state?.finale?.stage.kind === "analytics" ? {} : "skip");
  const now = useServerNow(500);
  return <TvView state={state} now={now} analytics={analytics} />;
}

/** Presentational, so the dev preview can render it with sample data. */
export function TvView({ state, now, analytics }: { state: TvState | undefined; now: number; analytics?: AnalyticsData | null }) {
  return (
    <div className="bg-app flex h-dvh w-full flex-col overflow-hidden text-cream" style={{ fontSize: "clamp(32px, 3.3vh, 72px)" }}>
      <FullscreenHint />
      {!state ? (
        <p className="m-auto">Verbindung wird hergestellt …</p>
      ) : state.phase === "FINISHED" && state.finale ? (
        <FinaleReveal finale={state.finale} analytics={analytics} />
      ) : (
        <>
          <Header state={state} now={now} />
          {state.phase === "LOBBY" ? <Lobby state={state} /> : state.phase === "FAMILIENRUNDE" ? <Familienrunde state={state} /> : <Board state={state} />}
        </>
      )}
      {state?.hat && state.hat.changedAt && now - state.hat.changedAt < HAT_HIGHLIGHT_MS && <HatHighlight hat={state.hat} />}
    </div>
  );
}

function Header({ state, now }: { state: TvState; now: number }) {
  return (
    <header className="flex items-center justify-between gap-[1em] px-[1.1em] pb-[0.35em] pt-[0.6em]">
      <div className="flex items-center gap-[0.45em]">
        <img src="/icon.svg" alt="" className="h-[1.6em] w-[1.6em] rounded-[0.3em]" />
        <h1 className="text-[1.35em] font-extrabold leading-none tracking-tight">
          Die <span className="text-gold">Weihnachts</span>familien
        </h1>
      </div>
      {state.phase === "COUNTDOWN" && state.countdownEndsAt ? (
        <div className="flex items-center gap-[0.5em] rounded-[0.5em] bg-gold px-[0.7em] py-[0.2em] text-pine-deep">
          <span className="text-[0.7em] font-bold uppercase tracking-wider">Familienrunde in</span>
          <span className="font-display tabular text-[1.4em] font-extrabold leading-none">{formatRemaining(state.countdownEndsAt - now)}</span>
        </div>
      ) : state.phase === "RUNNING" ? (
        <span className="flex items-center gap-[0.35em] rounded-full bg-cream/10 px-[0.6em] py-[0.15em] text-[0.7em] font-bold uppercase tracking-wider">
          <span className="h-[0.55em] w-[0.55em] animate-pulse rounded-full bg-paeckli-red" /> Live
        </span>
      ) : null}
    </header>
  );
}

function Panel({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card flex min-h-0 flex-col px-[0.7em] pb-[0.6em] pt-[0.5em] ${className}`}>
      <h2 className="eyebrow mb-[0.4em] !text-[0.6em]">{title}</h2>
      {children}
    </section>
  );
}

function PlaceBadge({ place }: { place: number }) {
  const medal = place === 1 ? "bg-gold text-pine-deep" : place === 2 ? "bg-[#cfd6d3] text-pine-deep" : place === 3 ? "bg-[#c98a4e] text-pine-deep" : "bg-cream/10 text-cream";
  return (
    <span className={`font-display tabular flex h-[1.5em] w-[1.5em] shrink-0 items-center justify-center rounded-full text-[0.9em] font-extrabold ${medal}`}>
      {place}
    </span>
  );
}

function Board({ state }: { state: TvState }) {
  const familyRef = useFlip(state.familyRanking.map((f) => f.familyId).join());
  const playerRef = useFlip(state.topPlayers.map((p) => p.playerId).join());

  return (
    <main className="grid min-h-0 flex-1 grid-cols-[7fr_5fr] grid-rows-[1fr_auto] gap-[0.55em] px-[1.1em] pb-[0.8em]">
      <Panel title="Familien">
        <ol className="flex min-h-0 flex-1 flex-col justify-around gap-[0.3em]">
          {state.familyRanking.map((f) => {
            const color = familyColor(f.colorKey);
            return (
              <li
                key={f.familyId}
                ref={familyRef(f.familyId)}
                className="flex items-center gap-[0.5em] rounded-[0.45em] bg-pine-deep/45 py-[0.25em] pl-[0.35em] pr-[0.5em]"
                style={{ boxShadow: `inset 0.28em 0 0 ${color.hex}` }}
              >
                <span className="w-[0.15em]" />
                <PlaceBadge place={f.place} />
                <span className="font-display min-w-0 flex-1 truncate text-[1.25em] font-bold leading-tight">{familyLabel(f.name)}</span>
                <span className="flex shrink-0 -space-x-[0.35em]">
                  {f.members.slice(0, 7).map(({ playerId: id, photoUrl, ageGroup }) => (
                    <span key={id} className="flex h-[1.45em] w-[1.45em] items-end justify-center overflow-hidden rounded-full bg-pine-light ring-[0.08em] ring-pine-deep">
                      <Animal seed={id} sweater={color.hex} size={40} bust photoUrl={photoUrl} age={ageGroup} className="h-[1.4em] w-auto" />
                    </span>
                  ))}
                  {f.members.length > 7 && (
                    <span className="flex h-[1.45em] w-[1.45em] items-center justify-center rounded-full bg-pine-light text-[0.55em] font-bold ring-[0.08em] ring-pine-deep">
                      +{f.members.length - 7}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </Panel>

      <Panel title="Top 5">
        {state.topPlayers.length === 0 ? (
          <p className="m-auto text-[0.8em] opacity-70">Noch hat niemand Punkte.</p>
        ) : (
          <ol className="flex flex-1 flex-col justify-start gap-[0.25em]">
            {state.topPlayers.map((p) => {
              const color = familyColor(p.colorKey);
              return (
                <li key={p.playerId} ref={playerRef(p.playerId)} className="flex items-center gap-[0.45em] rounded-[0.45em] bg-pine-deep/45 px-[0.35em] py-[0.15em]">
                  <PlaceBadge place={p.place} />
                  <span className="flex h-[1.7em] w-[1.7em] shrink-0 items-end justify-center overflow-hidden rounded-full bg-pine-light">
                    <Animal seed={p.playerId} sweater={color.hex} size={48} bust hat={p.hasHat} photoUrl={p.photoUrl} age={p.ageGroup} className="h-[1.65em] w-auto" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[1.05em] font-bold">{p.name}</span>
                  {p.hasHat && <HatIcon className="h-[0.95em] w-auto shrink-0" />}
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <Panel title="Neuigkeiten" className="col-span-2">
        <ul className="flex flex-col gap-[0.15em]">
          {state.feed.length === 0 && <li className="opacity-70">Hier erscheint, was gerade passiert.</li>}
          {state.feed.map((f, i) => (
            <li
              key={f.feedId}
              className={`flex items-baseline gap-[0.5em] leading-snug ${i === 0 ? "font-semibold" : "opacity-75"}`}
              style={i === 0 ? { animation: "fadein 0.7s ease-out" } : undefined}
            >
              <span className="tabular shrink-0 text-[0.65em] opacity-70">
                {new Date(f.createdAt).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className={`min-w-0 ${i === 0 ? "text-[1em]" : "truncate text-[0.9em]"}`}>{f.text}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </main>
  );
}

function Lobby({ state }: { state: TvState }) {
  const families = state.lobbyFamilies ?? [];
  const total = families.reduce((n, f) => n + f.members.length, 0);
  const many = families.length > 4; // 5–6 families: three narrower columns
  return (
    <main className="grid min-h-0 flex-1 grid-cols-[4fr_7fr] gap-[0.7em] px-[1.1em] pb-[0.8em]">
      <section className="flex flex-col justify-center gap-[0.5em]">
        <p className="eyebrow !text-[0.6em]">Willkommen</p>
        <p className="font-display text-[2.4em] font-extrabold leading-[1.02] tracking-tight">Scanne deine Karte und mach mit.</p>
        <p className="text-[0.85em] opacity-80">Handykamera auf den QR-Code halten. Du kommst in eine Familie und forderst die anderen heraus.</p>
        <p className="font-display mt-[0.4em] text-[1.1em] font-bold">
          <span className="tabular text-gold">{total}</span> {total === 1 ? "Person ist" : "Personen sind"} schon da.
        </p>
      </section>
      <section className={`grid min-h-0 gap-[0.5em] ${many ? "grid-cols-3" : "grid-cols-2"}`}>
        {families.map((f) => {
          const color = familyColor(f.colorKey);
          return (
            <div key={f.familyId} className="card flex min-h-0 flex-col overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 110%, ${color.hex}40, rgb(26 69 53 / 0.85) 70%)` }}>
              <p className="flex items-center gap-[0.35em] px-[0.5em] pt-[0.35em] text-[0.75em] font-bold">
                <span className="h-[0.6em] w-[0.6em] rounded-full" style={{ backgroundColor: color.hex }} />
                {familyLabel(f.name)}
              </p>
              <div className="mt-auto px-[0.3em]">
                <FamilyPhoto members={f.members} color={color.hex} size={many ? 78 : 92} perRow={4} large />
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}

function Familienrunde({ state }: { state: TvState }) {
  if (state.quiz) return <QuizAnswer quiz={state.quiz} />;
  if (state.quizQuestions) return <QuizQuestions questions={state.quizQuestions} />;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-[0.8em] px-[1.1em] pb-[1em] text-center">
      <p className="eyebrow !text-[0.7em]">Finale</p>
      <p className="font-display text-[3.2em] font-extrabold leading-none tracking-tight text-gold">Familienrunde läuft</p>
      <div className="mt-[0.4em] flex flex-wrap justify-center gap-[0.5em]">
        {state.familyRanking.map((f) => (
          <span key={f.familyId} className="font-display rounded-[0.4em] px-[0.6em] py-[0.2em] text-[0.9em] font-bold" style={{ backgroundColor: familyColor(f.colorKey).hex, color: familyColor(f.colorKey).fg }}>
            {familyLabel(f.name)}
          </span>
        ))}
      </div>
    </main>
  );
}

/** FR-44a: the ten questions for guessing, before the reveal. */
function QuizQuestions({ questions }: { questions: string[] }) {
  return (
    <main className="flex flex-1 flex-col gap-[0.5em] px-[1.4em] pb-[0.8em]">
      <div className="text-center">
        <p className="eyebrow !text-[0.7em]">Familienrunde · Spiel 3</p>
        <p className="font-display text-[1.9em] font-extrabold leading-none tracking-tight text-gold">Das grosse Quiz: Ratet mit!</p>
      </div>
      <ol className="mx-auto grid w-full max-w-[94%] flex-1 grid-cols-2 content-center gap-x-[1.2em] gap-y-[0.45em] text-[0.8em]">
        {questions.map((q, i) => (
          <li key={i} className="flex items-baseline gap-[0.5em] rounded-[0.4em] bg-cream/8 px-[0.6em] py-[0.35em]">
            <span className="font-display tabular font-extrabold text-gold">{i + 1}.</span>
            <span className="font-semibold leading-snug">{q}</span>
          </li>
        ))}
      </ol>
      <p className="text-center text-[0.75em] opacity-75">Die Fragen stehen auch auf euren Handys unter «Meine Familie».</p>
    </main>
  );
}

/** FR-44a: one quiz question with its answer, revealed by the admin. */
function QuizAnswer({ quiz }: { quiz: NonNullable<TvState["quiz"]> }) {
  const time = quiz.at ? new Date(quiz.at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <main key={quiz.step} className="flex flex-1 flex-col items-center justify-center gap-[0.7em] px-[1.6em] pb-[1em] text-center">
      <p className="eyebrow !text-[0.7em]">
        Quiz · Frage {quiz.step} von {quiz.total}
      </p>
      <p className="max-w-[90%] text-[1.7em] font-extrabold leading-tight tracking-tight">{quiz.question}</p>
      <div className="mt-[0.3em] flex flex-wrap items-center justify-center gap-[0.6em]" style={{ animation: "pop 0.7s ease-out 0.4s both" }}>
        {quiz.winners.length === 0 ? (
          <span className="font-display text-[2em] font-extrabold text-gold">Niemand</span>
        ) : (
          quiz.winners.map((group, i) => (
            <span key={i} className="flex items-center gap-[0.3em]">
              {i > 0 && <span className="px-[0.3em] text-[1.2em] font-bold opacity-70">und</span>}
              {group.map((f, j) => (
                <span key={f.familyId} className="flex items-center gap-[0.3em]">
                  {j > 0 && <span className="text-[1.6em] font-extrabold">+</span>}
                  <span
                    className="font-display rounded-[0.4em] px-[0.6em] py-[0.25em] text-[1.6em] font-extrabold"
                    style={{ backgroundColor: familyColor(f.colorKey).hex, color: familyColor(f.colorKey).fg }}
                  >
                    {familyLabel(f.name)}
                  </span>
                </span>
              ))}
            </span>
          ))
        )}
      </div>
      {quiz.detail && (
        <p className="max-w-[85%] text-[1em] opacity-85" style={{ animation: "fadein 0.6s ease-out 0.9s both" }}>
          {time && `${time}: `}
          {quiz.detail}
        </p>
      )}
    </main>
  );
}

function HatHighlight({ hat }: { hat: NonNullable<TvState["hat"]> }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-pine-deep/80">
      <div className="flex flex-col items-center gap-[0.3em] rounded-[0.7em] bg-cream px-[1.6em] py-[0.9em] text-pine-deep shadow-2xl" style={{ animation: "pop 0.6s ease-out" }}>
        <Animal seed={hat.playerId} sweater={familyColor(hat.colorKey).hex} size={200} hat photoUrl={hat.photoUrl} age={hat.ageGroup} className="h-[5.5em] w-auto" />
        <p className="eyebrow !text-[0.6em] !text-pine/70">Neue Weihnachtsmütze</p>
        <p className="font-display text-[1.8em] font-extrabold leading-none">Sie wandert zu {hat.name}!</p>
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
      className="fixed bottom-[0.4em] right-[0.5em] z-40 rounded-[0.3em] bg-pine-light px-[0.5em] py-[0.15em] text-[0.45em] opacity-50"
    >
      Vollbild
    </button>
  );
}
