import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { useServerNow } from "../lib/clock";
import { paeckliKind, valueText } from "../lib/format";
import { useRun } from "../lib/useRun";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { clockTime, panelClass, smallButton, smallPrimary } from "./styles";

type Row = FunctionReturnType<typeof api.encounters.adminList>[number];

const STUCK_MS = 30 * 60_000;

const STATE_LABEL: Record<string, string> = {
  PENDING: "Anfrage offen",
  ACTIVE: "Läuft",
  COMPLETED: "Gespielt",
  ABORTED: "Abgebrochen",
  DECLINED: "Abgelehnt",
  CANCELLED: "Zurückgezogen",
  EXPIRED: "Abgelaufen",
};

const FILTERS = [
  { key: "open", label: "Offen und laufend", match: (r: Row) => r.state === "PENDING" || r.state === "ACTIVE" },
  { key: "completed", label: "Gespielt", match: (r: Row) => r.state === "COMPLETED" },
  { key: "all", label: "Alle", match: () => true },
] as const;

function resultText(r: Row): string {
  if (r.state !== "COMPLETED") return "";
  if (r.color === "red") return `${r.winnerName} gewinnt`;
  return r.result === "success" ? `Geschafft${r.answer ? ` («${r.answer}»)` : ""}` : "Nicht geschafft";
}

/** FR-51: list with filter; resolve open ones, void completed ones; flag ACTIVE older than 30 min. */
export function EncountersPanel({ adminToken }: { adminToken: string }) {
  const rows = useQuery(api.encounters.adminList, { adminToken });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("open");
  const now = useServerNow(30_000);
  if (!rows) return null;
  const match = FILTERS.find((f) => f.key === filter)!.match;
  const shown = rows.filter(match);
  const stuck = rows.filter((r) => r.state === "ACTIVE" && r.acceptedAt && now - r.acceptedAt > STUCK_MS).length;

  return (
    <section className={panelClass}>
      <h2 className="text-2xl font-bold">Begegnungen</h2>
      {stuck > 0 && (
        <p className="rounded-xl bg-gold px-3 py-2 font-bold text-pine">
          {stuck} {stuck === 1 ? "Begegnung läuft" : "Begegnungen laufen"} seit über 30 Minuten.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)} className={filter === f.key ? smallPrimary : smallButton}>
            {f.label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="opacity-80">Keine.</p>}
      <ul className="flex flex-col gap-2">
        {shown.map((r) => (
          <EncounterRow key={r.encounterId} adminToken={adminToken} row={r} stuck={r.state === "ACTIVE" && !!r.acceptedAt && now - r.acceptedAt > STUCK_MS} />
        ))}
      </ul>
    </section>
  );
}

type Outcome = "success" | "fail" | "challenger_won" | "target_won" | "abort";

function EncounterRow({ adminToken, row, stuck }: { adminToken: string; row: Row; stuck: boolean }) {
  const resolve = useMutation(api.encounters.adminResolve);
  const voidEncounter = useMutation(api.encounters.adminVoid);
  const { run, pending, error } = useRun();
  const [confirm, setConfirm] = useState<{ outcome: Outcome | "void"; label: string } | null>(null);
  const args = { adminToken, encounterId: row.encounterId };

  const outcomes: { outcome: Outcome; label: string }[] =
    row.state === "ACTIVE"
      ? row.color === "green"
        ? [
            { outcome: "success", label: "Geschafft" },
            { outcome: "fail", label: "Nicht geschafft" },
          ]
        : [
            { outcome: "challenger_won", label: `${row.challengerName} gewinnt` },
            { outcome: "target_won", label: `${row.targetName} gewinnt` },
          ]
      : [];

  return (
    <li className={`flex flex-col gap-2 rounded-xl bg-pine p-3 ${stuck ? "border-2 border-gold" : ""} ${row.voided ? "opacity-60" : ""}`}>
      <p>
        <span className="opacity-80">{clockTime(row.createdAt)}</span> · <strong>{row.challengerName}</strong> →{" "}
        <strong>{row.targetName}</strong>
      </p>
      <p className="text-base">
        {paeckliKind(row.color)} «{row.title}» · {valueText(row.color, row.value)} · {STATE_LABEL[row.state]}
        {resultText(row) && ` · ${resultText(row)}`}
        {row.voided && " · annulliert"}
        {stuck && " · seit über 30 Minuten"}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {outcomes.map((o) => (
          <button key={o.outcome} className={smallButton} disabled={pending} onClick={() => setConfirm(o)}>
            {o.label}
          </button>
        ))}
        {(row.state === "PENDING" || row.state === "ACTIVE") && (
          <button className={smallButton} disabled={pending} onClick={() => setConfirm({ outcome: "abort", label: "Abbrechen" })}>
            Abbrechen
          </button>
        )}
        {row.state === "COMPLETED" && !row.voided && (
          <button className={smallButton} disabled={pending} onClick={() => setConfirm({ outcome: "void", label: "Annullieren" })}>
            Annullieren
          </button>
        )}
      </div>
      {confirm && (
        <ConfirmDialog
          title={confirm.outcome === "void" ? "Begegnung annullieren?" : `Auflösen: ${confirm.label}?`}
          confirmLabel={`Ja, ${confirm.label.toLowerCase()}`}
          pending={pending}
          onConfirm={async () => {
            await run(() => (confirm.outcome === "void" ? voidEncounter(args) : resolve({ ...args, outcome: confirm.outcome as Outcome })));
            setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        >
          <p className="text-xl">
            {row.challengerName} gegen {row.targetName}: «{row.title}».
          </p>
          {confirm.outcome === "void" && <p className="text-xl">Die Punkte werden zurückgebucht. Die Feed-Zeile bleibt, du kannst sie im Feed ausblenden.</p>}
        </ConfirmDialog>
      )}
    </li>
  );
}
