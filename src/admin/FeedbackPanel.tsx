import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { OPEN_QUESTIONS, SCALE, SCALE_QUESTIONS } from "../../convex/lib/feedbackQuestions";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { panelClass, smallButton } from "./styles";

const labelOf = (value: number) => SCALE.find((s) => s.value === value)?.label ?? String(value);

/** Bar shades from "trifft zu" (full gold) to "trifft nicht zu" (faint). */
const SHADES: Record<number, string> = {
  5: "rgb(201 162 39 / 1)",
  4: "rgb(201 162 39 / 0.7)",
  3: "rgb(246 241 228 / 0.45)",
  2: "rgb(246 241 228 / 0.25)",
  1: "rgb(246 241 228 / 0.1)",
};

const dateTime = (ms: number) =>
  new Date(ms).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function csvCell(value: string): string {
  return /[",;\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** FR-61: feedback from /feedback, summary per scale question and every entry. */
export function FeedbackPanel({ adminToken }: { adminToken: string }) {
  const rows = useQuery(api.feedback.adminList, { adminToken });
  const remove = useMutation(api.feedback.remove);
  const [toDelete, setToDelete] = useState<Id<"feedback"> | null>(null);

  if (rows === undefined) return <p className="opacity-75">Lädt …</p>;

  function downloadCsv() {
    const header = ["Zeit", "Name", ...SCALE_QUESTIONS.map((q) => q.text), ...OPEN_QUESTIONS.map((q) => q.text)];
    const lines = rows!.map((r) => [
      new Date(r.createdAt).toISOString(),
      r.name ?? "",
      ...SCALE_QUESTIONS.map((q) => (r.ratings[q.key] ? labelOf(r.ratings[q.key]) : "")),
      ...OPEN_QUESTIONS.map((q) => r.answers[q.key] ?? ""),
    ]);
    // BOM so Excel opens the umlauts correctly; ";" is Excel's separator in de-CH.
    const csv = "﻿" + [header, ...lines].map((l) => l.map(csvCell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "feedback.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={panelClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            Feedback · {rows.length} {rows.length === 1 ? "Antwort" : "Antworten"}
          </h2>
          {rows.length > 0 && (
            <button onClick={downloadCsv} className={smallButton}>
              Als CSV herunterladen
            </button>
          )}
        </div>
        <p className="text-base opacity-80">
          Die Gäste füllen es unter <span className="font-bold">wfamilien.ch/feedback</span> aus. Alles ist freiwillig und anonym,
          ausser jemand gibt einen Namen an.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          {SCALE.map((s) => (
            <span key={s.value} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: SHADES[s.value] }} />
              {s.label}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-4">
          {SCALE_QUESTIONS.map((q, i) => {
            const values = rows.flatMap((r) => (r.ratings[q.key] ? [r.ratings[q.key]] : []));
            const counts = SCALE.map((s) => ({ ...s, count: values.filter((v) => v === s.value).length }));
            return (
              <div key={q.key} className="flex flex-col gap-1.5">
                <p className="text-base font-bold">
                  {i + 1}. {q.text}
                </p>
                {values.length === 0 ? (
                  <p className="text-sm opacity-60">Noch keine Antworten.</p>
                ) : (
                  <>
                    <div className="flex h-5 overflow-hidden rounded-sm border border-cream/15">
                      {counts.map(
                        (c) =>
                          c.count > 0 && (
                            <div
                              key={c.value}
                              title={`${c.label}: ${c.count}`}
                              style={{ width: `${(c.count / values.length) * 100}%`, background: SHADES[c.value] }}
                            />
                          ),
                      )}
                    </div>
                    <p className="tabular text-sm opacity-80">
                      {counts.map((c) => `${c.label} ${c.count}`).join(" · ")} · {values.length} beantwortet
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {rows.length === 0 ? (
        <p className="opacity-75">Noch kein Feedback.</p>
      ) : (
        rows.map((r) => {
          const answered = SCALE_QUESTIONS.filter((q) => r.ratings[q.key]);
          const texts = OPEN_QUESTIONS.filter((q) => r.answers[q.key]);
          return (
            <article key={r.feedbackId} className={panelClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-lg font-bold">
                  {r.name ?? <span className="opacity-70">Anonym</span>}
                  <span className="ml-2 text-sm font-normal opacity-70">{dateTime(r.createdAt)}</span>
                </p>
                <button onClick={() => setToDelete(r.feedbackId)} className={smallButton}>
                  Löschen
                </button>
              </div>
              {texts.map((q) => (
                <div key={q.key}>
                  <p className="text-sm font-bold text-gold-soft">{q.text}</p>
                  <p className="whitespace-pre-wrap text-base">{r.answers[q.key]}</p>
                </div>
              ))}
              {answered.length > 0 && (
                <ul className="flex flex-col gap-0.5 text-sm">
                  {answered.map((q) => (
                    <li key={q.key}>
                      <span className="opacity-70">{q.text}</span> <span className="font-bold">{labelOf(r.ratings[q.key])}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })
      )}

      {toDelete && (
        <ConfirmDialog
          title="Feedback löschen?"
          confirmLabel="Ja, löschen"
          onConfirm={async () => {
            await remove({ adminToken, feedbackId: toDelete });
            setToDelete(null);
          }}
          onCancel={() => setToDelete(null)}
        >
          <p>Das Feedback ist danach weg. Das geht nicht rückgängig.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
