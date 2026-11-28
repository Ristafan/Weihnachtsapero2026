import { useConvex, useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { useServerNow } from "../lib/clock";
import { reasonText } from "../lib/format";
import { useRun } from "../lib/useRun";
import { clockTime, inputClass, panelClass, smallButton, smallPrimary } from "./styles";

const LAST_EXPORT_KEY = "wf.lastExport";
const EXPORT_REMINDER_MS = 60 * 60_000;

function readLastExport(): number | null {
  try {
    const raw = localStorage.getItem(LAST_EXPORT_KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

/** FR-55 export (with an hourly reminder, §13) and FR-56 seeding test players. */
export function ToolsPanel({ adminToken }: { adminToken: string }) {
  const convex = useConvex();
  const seed = useMutation(api.testing.seedPlayers);
  const { run, pending, error } = useRun();
  const [lastExport, setLastExport] = useState(readLastExport);
  const [exportError, setExportError] = useState<string | null>(null);
  const [seedCount, setSeedCount] = useState("8");
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const now = useServerNow(60_000);
  const due = lastExport === null || now - lastExport > EXPORT_REMINDER_MS;

  async function exportJson() {
    setExportError(null);
    try {
      const data = await convex.query(api.backup.exportAll, { adminToken });
      const exportedAt = new Date();
      const blob = new Blob([JSON.stringify({ exportedAt: exportedAt.toISOString(), ...data }, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `weihnachtsfamilien-backup-${exportedAt.toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      try {
        localStorage.setItem(LAST_EXPORT_KEY, String(exportedAt.getTime()));
      } catch {
        // storage unavailable: the reminder just stays on
      }
      setLastExport(exportedAt.getTime());
    } catch {
      setExportError(reasonText("unknown"));
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-2xl font-bold">Sicherung und Test</h2>
      <p className={due ? "rounded-xl bg-gold px-3 py-2 font-bold text-pine" : ""}>
        {lastExport ? `Letzter Export auf diesem Gerät: ${clockTime(lastExport)}.` : "Noch kein Export auf diesem Gerät."}
        {due && " Zeit für einen Export (stündlich)."}
      </p>
      <button className={smallPrimary} onClick={exportJson}>
        Export herunterladen (JSON)
      </button>
      {exportError && <p role="alert">{exportError}</p>}

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-cream/20 pt-3">
        <span>Testspieler erzeugen:</span>
        <input value={seedCount} onChange={(e) => setSeedCount(e.target.value)} inputMode="numeric" className={`${inputClass} w-20`} />
        <button
          className={smallButton}
          disabled={pending}
          onClick={async () => {
            setSeedMessage(null);
            const result = await run(() => seed({ adminToken, count: Number(seedCount) }));
            if (result?.ok) setSeedMessage(`${result.created} Testspieler erzeugt.`);
          }}
        >
          Erzeugen
        </button>
      </div>
      {seedMessage && <p role="status">{seedMessage}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
