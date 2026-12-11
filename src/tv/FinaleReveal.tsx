import type { AnalyticsData } from "../admin/AnalyticsPanel";
import { PointsChart } from "../admin/PointsChart";
import { familyColor, familyLabel } from "../lib/format";
import { Animal } from "../ui/Animal";
import type { TvState } from "./TvScreen";

type Finale = NonNullable<TvState["finale"]>;
type PodiumPlayer = Finale["podium"][number];

/**
 * FR-45, stepped by the admin (sequence in convex/lib/finale.ts):
 * intro → families from last to 3rd one by one, then 2nd and 1st together →
 * podium 3rd, 2nd, 1st one by one → "Danke" → analytics.
 */
export function FinaleReveal({ finale, analytics }: { finale: Finale; analytics?: AnalyticsData | null }) {
  const stage = finale.stage;

  if (stage.kind === "intro") {
    return (
      <div className="m-auto text-center">
        <p className="eyebrow !text-[0.7em]">Finale</p>
        <p className="font-display mt-[0.2em] text-[3em] font-extrabold leading-none tracking-tight text-gold">Das Spiel ist vorbei!</p>
        <p className="mt-[0.6em] text-[1.2em]">Gleich kommt die Auflösung …</p>
      </div>
    );
  }
  if (stage.kind === "families") return <Families finale={finale} revealed={stage.revealed} />;
  if (stage.kind === "players") return <Podium players={finale.podium} fromPlace={stage.fromPlace} />;
  if (stage.kind === "analytics") return <Analytics data={analytics} />;
  return (
    <div className="m-auto text-center">
      <p className="font-display text-[4em] font-extrabold leading-none tracking-tight text-gold">Danke!</p>
      <p className="mt-[0.5em] text-[1.3em]">Schöne Weihnachten und es guets Neus.</p>
    </div>
  );
}

function Families({ finale, revealed }: { finale: Finale; revealed: number }) {
  const total = finale.familiesLastToFirst.length;
  // The final family step uncovers 2nd and 1st at the same time.
  const fresh = revealed === total ? Math.min(2, total) : 1;
  const shown = finale.familiesLastToFirst.slice(0, revealed).reverse(); // best first
  return (
    <div className="m-auto flex w-[78%] flex-col gap-[0.45em]">
      <h2 className="mb-[0.3em] text-center text-[1.5em] font-extrabold tracking-tight text-gold">Die Familien</h2>
      {shown.map((f, i) => {
        const color = familyColor(f.colorKey);
        const isNew = i < fresh;
        const winner = revealed === total && f.place === 1;
        return (
          <div
            key={f.familyId}
            className={`flex items-center gap-[0.7em] rounded-[0.5em] px-[0.8em] ${winner ? "py-[0.55em] text-[1.45em]" : isNew ? "py-[0.45em] text-[1.25em]" : "py-[0.3em]"}`}
            style={{
              backgroundColor: color.hex,
              color: color.fg,
              backgroundImage: "linear-gradient(135deg, rgb(255 255 255 / 0.18), transparent 50%)",
              boxShadow: winner ? "0 0 0 0.12em var(--color-gold), 0 0 1.2em 0.2em rgb(233 185 49 / 0.45)" : undefined,
              animation: isNew ? `pop 0.7s ease-out ${i * 0.15}s both` : undefined,
            }}
          >
            <span className="font-display tabular w-[1.6em] text-right font-extrabold">{f.place}.</span>
            <span className="font-display flex-1 truncate font-extrabold">{familyLabel(f.name)}</span>
            <span className="font-display tabular font-extrabold">{"points" in f ? `${f.points}` : ""}</span>
            <span className="text-[0.6em] font-bold opacity-80">Punkte</span>
          </div>
        );
      })}
    </div>
  );
}

/** Podium 2 · 1 · 3; a place shows its players once revealed, else a "?". */
function Podium({ players, fromPlace }: { players: PodiumPlayer[]; fromPlace: number }) {
  const columns = [2, 1, 3];
  const pedestal: Record<number, string> = { 1: "h-[3.2em]", 2: "h-[2.2em]", 3: "h-[1.5em]" };
  return (
    <div className="m-auto flex w-[86%] flex-col items-center">
      <h2 className="mb-[0.4em] text-center text-[1.5em] font-extrabold tracking-tight text-gold">Die besten Spielerinnen und Spieler</h2>
      <div className="flex w-full items-end justify-center gap-[0.8em]">
        {columns.map((place) => {
          const atPlace = players.filter((p) => p.place === place);
          const visible = place >= fromPlace;
          const isNew = place === fromPlace;
          return (
            <div key={place} className="flex w-[30%] flex-col items-center">
              <div className="flex min-h-[6.5em] items-end justify-center gap-[0.4em]">
                {visible && atPlace.length > 0 ? (
                  atPlace.map((p) => (
                    <div key={p.playerId} className="flex flex-col items-center" style={{ animation: isNew ? "pop 0.8s ease-out both" : undefined }}>
                      <Animal
                        seed={p.playerId}
                        sweater={familyColor(p.colorKey).hex}
                        size={200}
                        hat={place === 1}
                        photoUrl={p.photoUrl}
                        age={p.ageGroup}
                        className={place === 1 ? "h-[5.2em] w-auto" : "h-[4em] w-auto"}
                      />
                      <p className={`font-display truncate font-extrabold leading-none tracking-tight ${place === 1 ? "text-[1.7em]" : "text-[1.3em]"}`}>{p.name}</p>
                      <p className="font-display tabular mt-[0.15em] text-[0.95em] font-bold text-gold">{p.points} Punkte</p>
                    </div>
                  ))
                ) : (
                  <p className="font-display pb-[0.4em] text-[3em] font-extrabold opacity-30">{atPlace.length > 0 ? "?" : ""}</p>
                )}
              </div>
              <div
                className={`mt-[0.3em] flex w-full items-start justify-center rounded-t-[0.3em] pt-[0.15em] ${pedestal[place]} ${place === 1 ? "bg-gold text-pine-deep" : "bg-cream/15"}`}
              >
                <span className="font-display text-[1.4em] font-extrabold">{place}.</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Last screen: the admin's analytics, laid out for the TV. */
function Analytics({ data }: { data?: AnalyticsData | null }) {
  if (!data) return <p className="m-auto opacity-80">Wird geladen …</p>;
  const lastEvent = data.familyEvents.at(-1)?.t;
  const start = data.startAt ?? lastEvent ?? 0;
  const end = lastEvent ?? start;
  const ranked = [...data.families].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "de-CH"));
  const tiles = [
    { label: "Begegnungen", value: data.counts.completed },
    { label: "Challenges geschafft", value: data.counts.greenSuccess },
    { label: "Duelle", value: data.counts.duels },
    { label: "Mitspielende", value: data.counts.players },
  ];
  return (
    <div className="flex h-full w-full flex-col gap-[0.5em] px-[1.1em] py-[0.7em]">
      <h2 className="text-[1.35em] font-extrabold tracking-tight">
        So lief der Abend <span className="text-gold">· Familienpunkte über die Zeit</span>
      </h2>
      <div className="flex min-h-0 flex-1 gap-[0.8em]">
        <div className="flex min-w-0 flex-[2.2] flex-col gap-[0.3em]">
          <ul className="flex flex-wrap gap-x-[0.9em] text-[0.7em]" aria-label="Legende">
            {ranked.map((f) => (
              <li key={f.familyId} className="flex items-center gap-[0.35em]">
                <span className="inline-block h-[0.2em] w-[1em] rounded" style={{ backgroundColor: familyColor(f.colorKey).hex }} />
                {familyLabel(f.name)}
              </li>
            ))}
          </ul>
          {data.familyEvents.length > 0 && <PointsChart families={data.families} events={data.familyEvents} start={start} end={end} />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-[0.45em] text-[0.75em]">
          <div className="grid grid-cols-2 gap-[0.4em]">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-[0.4em] border border-cream/15 px-[0.6em] py-[0.4em]">
                <p className="font-display tabular text-[1.8em] font-extrabold leading-none">{t.value}</p>
                <p className="mt-[0.2em] opacity-75">{t.label}</p>
              </div>
            ))}
          </div>
          <TopList title="Am meisten unterwegs" items={data.mostActive.slice(0, 3).map((p) => [p.name, `${p.count}×`])} />
          <TopList title="Beliebteste Päckli" items={data.favourites.slice(0, 3).map((p) => [p.title, `${p.count}×`])} />
        </div>
      </div>
    </div>
  );
}

function TopList({ title, items }: { title: string; items: [string, string][] }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-[0.4em] border border-cream/15 px-[0.6em] py-[0.4em]">
      <p className="eyebrow !text-[0.75em]">{title}</p>
      <ol className="tabular mt-[0.2em] flex flex-col gap-[0.1em]">
        {items.map(([name, count], i) => (
          <li key={name} className="flex justify-between gap-[0.5em]">
            <span className="truncate">
              {i + 1}. {name}
            </span>
            <span className="opacity-75">{count}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
