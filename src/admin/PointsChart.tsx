import { useMemo, useRef, useState } from "react";
import { familyColor } from "../lib/format";

export type ChartFamily = { familyId: string; name: string; colorKey: string };
export type ChartEvent = { t: number; familyId: string; delta: number };

// Chart surface and text tokens (dark surface; text never wears series colors).
const SURFACE = "#0b261c";
const GRID = "rgb(246 241 228 / 0.12)";
const AXIS_TEXT = "rgb(246 241 228 / 0.7)";
const LABEL_TEXT = "#f6f1e4";

const W = 960;
const H = 440;
const M = { top: 20, right: 170, bottom: 36, left: 48 };
const IW = W - M.left - M.right;
const IH = H - M.top - M.bottom;
const MIN_LABEL_GAP = 24;

type Series = { family: ChartFamily; hex: string; points: { t: number; v: number }[] };

function niceStep(range: number, target: number) {
  const raw = range / target;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const hhmm = (t: number) => new Date(t).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

/** Value of a step series at time t. */
function valueAt(points: { t: number; v: number }[], t: number) {
  let v = 0;
  for (const p of points) {
    if (p.t > t) break;
    v = p.v;
  }
  return v;
}

/**
 * Family points over time as step lines (points change in discrete jumps).
 * Identity is never color-alone: legend + end labels with name and value,
 * plus a hover readout and a table view next to it. The fixed family colors
 * (glow bracelets) don't all reach 3:1 on the dark surface, hence the labels.
 */
export function PointsChart({ families, events, start, end }: { families: ChartFamily[]; events: ChartEvent[]; start: number; end: number }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);

  const series: Series[] = useMemo(
    () =>
      families.map((family) => {
        let v = 0;
        const points = [{ t: start, v: 0 }];
        for (const e of events) {
          if (e.familyId !== family.familyId) continue;
          v += e.delta;
          points.push({ t: Math.max(e.t, start), v });
        }
        return { family, hex: familyColor(family.colorKey).hex, points };
      }),
    [families, events, start],
  );

  const values = series.flatMap((s) => s.points.map((p) => p.v));
  const yMin = Math.min(0, ...values);
  const yMaxRaw = Math.max(10, ...values);
  const yStep = niceStep(yMaxRaw - yMin, 5);
  const yMax = Math.ceil(yMaxRaw / yStep) * yStep;
  const yLow = Math.floor(yMin / yStep) * yStep;
  const span = Math.max(end - start, 60_000);
  const x = (t: number) => M.left + ((t - start) / span) * IW;
  const y = (v: number) => M.top + IH - ((v - yLow) / (yMax - yLow)) * IH;

  const yTicks: number[] = [];
  for (let v = yLow; v <= yMax + 1e-9; v += yStep) yTicks.push(v);
  const xStepMin = [5, 10, 15, 30, 60, 120].find((m) => span / (m * 60_000) <= 8) ?? 240;
  const xTicks: number[] = [];
  const first = Math.ceil(start / (xStepMin * 60_000)) * xStepMin * 60_000;
  for (let t = first; t <= end; t += xStepMin * 60_000) xTicks.push(t);

  // End labels: spread apart vertically when they collide, with a leader line.
  const ends = series
    .map((s) => ({ s, v: s.points.at(-1)!.v, y: y(s.points.at(-1)!.v) }))
    .sort((a, b) => a.y - b.y)
    .map((e) => ({ ...e, labelY: e.y }));
  for (let i = 1; i < ends.length; i++) ends[i].labelY = Math.max(ends[i].labelY, ends[i - 1].labelY + MIN_LABEL_GAP);
  const overflow = ends.length ? ends.at(-1)!.labelY - (M.top + IH) : 0;
  if (overflow > 0) for (const e of ends) e.labelY -= overflow;

  function onMove(ev: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * W;
    if (px < M.left || px > M.left + IW) return setHoverT(null);
    setHoverT(start + ((px - M.left) / IW) * span);
  }

  const hoverRows =
    hoverT === null
      ? []
      : series.map((s) => ({ name: s.family.name, hex: s.hex, v: valueAt(s.points, hoverT) })).sort((a, b) => b.v - a.v);
  const hoverX = hoverT === null ? 0 : x(hoverT);

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        role="img"
        aria-label="Familienpunkte über die Zeit"
        onPointerMove={onMove}
        onPointerLeave={() => setHoverT(null)}
      >
        <rect x="0" y="0" width={W} height={H} fill={SURFACE} rx="8" />
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={M.left + IW} y1={y(v)} y2={y(v)} stroke={v === 0 ? "rgb(246 241 228 / 0.35)" : GRID} strokeWidth="1" />
            <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize="13" fill={AXIS_TEXT} className="tabular">
              {v}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 12} textAnchor="middle" fontSize="13" fill={AXIS_TEXT} className="tabular">
            {hhmm(t)}
          </text>
        ))}

        {series.map((s) => {
          let d = `M${x(s.points[0].t)},${y(s.points[0].v)}`;
          for (let i = 1; i < s.points.length; i++) d += ` H${x(s.points[i].t)} V${y(s.points[i].v)}`;
          d += ` H${x(end)}`;
          return <path key={s.family.familyId} d={d} fill="none" stroke={s.hex} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />;
        })}

        {ends.map((e) => (
          <g key={e.s.family.familyId}>
            <circle cx={x(end)} cy={e.y} r="5" fill={e.s.hex} stroke={SURFACE} strokeWidth="2" />
            {Math.abs(e.labelY - e.y) > 2 && (
              <path d={`M${x(end) + 6},${e.y} L${x(end) + 14},${e.labelY}`} stroke={AXIS_TEXT} strokeWidth="1" fill="none" />
            )}
            <text x={x(end) + 18} y={e.labelY} dy="0.32em" fontSize="15" fill={LABEL_TEXT} fontWeight="700">
              {e.s.family.name.length > 15 ? `${e.s.family.name.slice(0, 14)}…` : e.s.family.name}
              <tspan fontWeight="400" fill={AXIS_TEXT} className="tabular">{`  ${e.v}`}</tspan>
            </text>
          </g>
        ))}

        {hoverT !== null && <line x1={hoverX} x2={hoverX} y1={M.top} y2={M.top + IH} stroke="rgb(246 241 228 / 0.5)" strokeWidth="1" />}
      </svg>

      {hoverT !== null && (
        <div
          className="pointer-events-none absolute top-2 rounded-md border border-cream/20 bg-pine-deep/95 px-3 py-2 text-sm shadow-lg"
          style={{ left: `${(hoverX / W) * 100}%`, transform: hoverX > W * 0.6 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
        >
          <p className="tabular mb-1 font-bold">{hhmm(hoverT)}</p>
          {hoverRows.map((r) => (
            <p key={r.name} className="flex items-center gap-2 whitespace-nowrap">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.hex }} />
              <span className="flex-1">{r.name}</span>
              <span className="tabular font-bold">{r.v}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
