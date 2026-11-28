import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import { useServerNow } from "../lib/clock";
import { familyColor, familyLabel } from "../lib/format";
import { PointsChart } from "./PointsChart";
import { panelClass, smallButton, smallPrimary } from "./styles";

export type AnalyticsData = FunctionReturnType<typeof api.analytics.overview>;

/** Admin "Analytik" tab: data container. */
export function AnalyticsPanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.analytics.overview, { adminToken });
  const status = useQuery(api.game.status);
  const now = useServerNow(30_000);
  if (!data || !status) return <p className="opacity-80">Wird geladen …</p>;
  return <AnalyticsView data={data} live={status.phase !== "FINISHED"} now={now} />;
}

const REASONS = [
  { key: "encounter", label: "Begegnungen" },
  { key: "familienrunde", label: "Familienrunde" },
  { key: "admin", label: "Korrekturen" },
  { key: "void", label: "Annulliert" },
] as const;

/** Presentational (also used by the dev preview). */
/** `now` drives the right edge of the chart while the game is live. */
export function AnalyticsView({ data, live, now }: { data: AnalyticsData; live: boolean; now: number }) {
  const presentRef = useRef<HTMLDivElement>(null);
  const [showTable, setShowTable] = useState(false);
  const lastEvent = data.familyEvents.at(-1)?.t;
  const start = data.startAt ?? lastEvent ?? now;
  const end = live ? Math.max(now, lastEvent ?? start) : (lastEvent ?? start);
  const ranked = [...data.families].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "de-CH"));
  const tiles = [
    { label: "Begegnungen gespielt", value: data.counts.completed },
    { label: "Challenges geschafft", value: data.counts.greenSuccess },
    { label: "Duelle", value: data.counts.duels },
    { label: "Spielerinnen und Spieler", value: data.counts.players },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div ref={presentRef} className="flex flex-col gap-4 bg-pine-deep p-4 [&:fullscreen]:justify-center [&:fullscreen]:p-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Analytik</p>
            <h2 className="text-2xl font-extrabold tracking-tight">Familienpunkte über die Zeit</h2>
          </div>
          <button className={smallPrimary} onClick={() => void presentRef.current?.requestFullscreen?.().catch(() => undefined)}>
            Präsentieren (Vollbild)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg border border-cream/15 p-3">
              <p className="font-display tabular text-3xl font-extrabold leading-none">{t.value}</p>
              <p className="mt-1 text-sm opacity-75">{t.label}</p>
            </div>
          ))}
        </div>

        {/* Legend: always present for ≥ 2 series; ordered by current rank. */}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Legende">
          {ranked.map((f) => (
            <li key={f.familyId} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: familyColor(f.colorKey).hex, height: 3 }} />
              {familyLabel(f.name)}
            </li>
          ))}
        </ul>

        {data.familyEvents.length === 0 ? (
          <p className="rounded-lg border border-cream/15 p-6 text-center opacity-75">Noch keine Punkte. Der Verlauf erscheint mit der ersten Begegnung.</p>
        ) : (
          <PointsChart families={data.families} events={data.familyEvents} start={start} end={end} />
        )}
      </div>

      <div className={panelClass}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">Punkte nach Herkunft</h3>
          <button className={smallButton} onClick={() => setShowTable((s) => !s)}>
            {showTable ? "Tabelle ausblenden" : "Als Tabelle zeigen"}
          </button>
        </div>
        {showTable && (
          <div className="overflow-x-auto">
            <table className="tabular w-full text-left text-sm">
              <thead>
                <tr className="border-b border-cream/20">
                  <th className="py-1.5 pr-3">Familie</th>
                  {REASONS.map((r) => (
                    <th key={r.key} className="py-1.5 pr-3 text-right">
                      {r.label}
                    </th>
                  ))}
                  <th className="py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((f) => (
                  <tr key={f.familyId} className="border-b border-cream/10">
                    <td className="py-1.5 pr-3 font-bold">{familyLabel(f.name)}</td>
                    {REASONS.map((r) => (
                      <td key={r.key} className="py-1.5 pr-3 text-right">
                        {data.familyEvents.filter((e) => e.familyId === f.familyId && e.reason === r.key).reduce((a, e) => a + e.delta, 0)}
                      </td>
                    ))}
                    <td className="py-1.5 text-right font-bold">{f.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={panelClass}>
          <h3 className="font-bold">Am meisten unterwegs</h3>
          {data.mostActive.length === 0 ? (
            <p className="text-sm opacity-75">Noch niemand.</p>
          ) : (
            <ol className="tabular flex flex-col gap-1 text-sm">
              {data.mostActive.map((p, i) => (
                <li key={p.name} className="flex justify-between gap-2">
                  <span>
                    {i + 1}. {p.name}
                  </span>
                  <span className="opacity-80">{p.count} Begegnungen</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className={panelClass}>
          <h3 className="font-bold">Beliebteste Päckli</h3>
          {data.favourites.length === 0 ? (
            <p className="text-sm opacity-75">Noch keines gespielt.</p>
          ) : (
            <ol className="tabular flex flex-col gap-1 text-sm">
              {data.favourites.map((p, i) => (
                <li key={p.title} className="flex justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    {i + 1}.
                    <span className={`h-2 w-2 rounded-sm ${p.color === "red" ? "bg-paeckli-red" : "bg-paeckli-green"}`} />
                    {p.title}
                  </span>
                  <span className="opacity-80">{p.count}×</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
