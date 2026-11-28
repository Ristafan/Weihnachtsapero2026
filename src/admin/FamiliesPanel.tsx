import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { MAX_FAMILIES, MIN_FAMILIES } from "../../convex/lib/colors";
import { familyColor, familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { inputClass, panelClass, smallButton } from "./styles";

type Family = FunctionReturnType<typeof api.admin.families>["families"][number];

/** FR-50: rename, correct family points (FR-49), set the count before registrations (FR-11). */
export function FamiliesPanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.families, { adminToken });
  const setFamilyCount = useMutation(api.admin.setFamilyCount);
  const { run, pending, error } = useRun();
  if (!data) return null;

  return (
    <section className={panelClass}>
      <h2 className="text-2xl font-bold">Familien</h2>
      {data.families.map((f) => (
        <FamilyRow key={f.familyId} adminToken={adminToken} family={f} />
      ))}
      <div className="flex flex-wrap items-center gap-2 border-t border-cream/20 pt-3">
        <span>Anzahl Familien (nur solange niemand angemeldet ist):</span>
        <select
          value={data.families.length}
          disabled={pending}
          onChange={(e) => run(() => setFamilyCount({ adminToken, count: Number(e.target.value) }))}
          className={inputClass}
        >
          {Array.from({ length: MAX_FAMILIES - MIN_FAMILIES + 1 }, (_, i) => MIN_FAMILIES + i).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function FamilyRow({ adminToken, family }: { adminToken: string; family: Family }) {
  const rename = useMutation(api.families.renameByAdmin);
  const correctPoints = useMutation(api.admin.correctPoints);
  const { run, pending, error } = useRun();
  const [name, setName] = useState(family.name);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const deltaValid = /^-?\d+$/.test(delta.trim()) && Number(delta) !== 0;

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-pine p-3">
      <p className="flex items-center gap-2 font-bold">
        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: familyColor(family.colorKey).hex }} />
        {familyLabel(family.name)} · {family.points} Punkte
      </p>
      <div className="flex flex-wrap gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} className={`${inputClass} flex-1`} />
        <button
          className={smallButton}
          disabled={pending || name.trim() === family.name}
          onClick={() => run(() => rename({ adminToken, familyId: family.familyId, name }))}
        >
          Umbenennen
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={delta} onChange={(e) => setDelta(e.target.value)} inputMode="numeric" placeholder="± Punkte" className={`${inputClass} w-28`} />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Grund" className={`${inputClass} flex-1`} />
        <button
          className={smallButton}
          disabled={pending || !deltaValid || !note.trim()}
          onClick={async () => {
            const result = await run(() => correctPoints({ adminToken, familyId: family.familyId, familyDelta: Number(delta), note }));
            if (result?.ok) {
              setDelta("");
              setNote("");
            }
          }}
        >
          Punkte korrigieren
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
