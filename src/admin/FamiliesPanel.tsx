import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { FAMILY_COLORS, MAX_FAMILIES, MIN_FAMILIES, parseColor } from "../../convex/lib/colors";
import { familyColor, familyLabel, reasonText } from "../lib/format";
import { useRun } from "../lib/useRun";
import { inputClass, panelClass, smallButton } from "./styles";

type Family = FunctionReturnType<typeof api.admin.families>["families"][number];

/** FR-50: rename, correct family points (FR-49), set the count in the lobby (FR-11), pick colors (FR-12). */
export function FamiliesPanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.families, { adminToken });
  const setFamilyCount = useMutation(api.admin.setFamilyCount);
  const { run, pending, error } = useRun();
  if (!data) return null;

  return (
    <section className={panelClass}>
      <h2 className="text-xl font-bold">Familien</h2>
      {data.families.map((f) => (
        <FamilyRow key={f.familyId} adminToken={adminToken} family={f} families={data.families} />
      ))}
      <div className="flex flex-wrap items-center gap-2 border-t border-cream/20 pt-3">
        <label htmlFor="family-count">Anzahl Familien (nur vor dem Spielstart):</label>
        <select
          id="family-count"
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
      <p className="text-sm opacity-75">
        Mehr Familien: Neue Gäste kommen zuerst in die neue Familie. Schon angemeldete Gäste verschiebst du im Tab «Spieler».
        Weniger Familien: Die letzte Familie fällt weg, sie muss leer sein.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function FamilyRow({ adminToken, family, families }: { adminToken: string; family: Family; families: Family[] }) {
  const rename = useMutation(api.families.renameByAdmin);
  const setColor = useMutation(api.families.setColor);
  const correctPoints = useMutation(api.admin.correctPoints);
  const { run, pending, error } = useRun();
  const [name, setName] = useState(family.name);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  // A color change can rename the family ("Familie Blau" → "Familie Weiss").
  useEffect(() => setName(family.name), [family.name]);
  const deltaValid = /^-?\d+$/.test(delta.trim()) && Number(delta) !== 0;

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-pine p-3">
      <p className="flex items-center gap-2 font-bold">
        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: familyColor(family.colorKey).hex }} />
        {familyLabel(family.name)} · {family.points} Punkte
      </p>
      <label className="flex flex-wrap items-center gap-2">
        Farbe:
        <select
          value={family.colorKey}
          disabled={pending}
          onChange={(e) => run(() => setColor({ adminToken, familyId: family.familyId, colorKey: e.target.value }))}
          className={inputClass}
        >
          {family.colorKey.startsWith("#") && <option value={family.colorKey}>Eigene Farbe</option>}
          {FAMILY_COLORS.map((c) => {
            const other = families.find((f) => f.colorKey === c.key && f.familyId !== family.familyId);
            return (
              <option key={c.key} value={c.key}>
                {c.name}
                {other ? ` (Tausch mit ${familyLabel(other.name)})` : ""}
              </option>
            );
          })}
        </select>
      </label>
      <CustomColor key={family.colorKey} current={familyColor(family.colorKey).hex} pending={pending} onSave={(hex) => run(() => setColor({ adminToken, familyId: family.familyId, colorKey: hex }))} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col gap-1">
          Name der Familie:
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} className={inputClass} />
        </label>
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

/** Color picker and hex field, kept in sync; saved with the button, not while dragging. */
function CustomColor({ current, pending, onSave }: { current: string; pending: boolean; onSave: (hex: string) => void }) {
  const [hex, setHex] = useState(current);
  const parsed = parseColor(hex);
  const color = parsed.ok ? familyColor(parsed.key) : null;
  const digits = hex.trim().replace(/^#/, "");
  const complete = /^[0-9a-f]{6}$/i.test(digits);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          Eigene Farbe:
          <input
            type="color"
            value={complete ? `#${digits.toLowerCase()}` : current.toLowerCase()}
            onChange={(e) => setHex(e.target.value.toUpperCase())}
            className="h-12 w-16 cursor-pointer rounded-md border border-cream/30 bg-pine-deep p-1"
          />
        </label>
        <label className="flex items-center gap-2">
          Hex:
          <input
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            maxLength={9}
            spellCheck={false}
            autoCapitalize="characters"
            placeholder="#1FB5B0"
            className={`${inputClass} w-32`}
          />
        </label>
        <button className={smallButton} disabled={pending || !color || color.hex === current} onClick={() => onSave(hex)}>
          Farbe speichern
        </button>
      </div>
      {color && color.hex !== current && (
        <p className="text-sm">
          <span className="rounded-md px-2 py-1 font-bold" style={{ backgroundColor: color.hex, color: color.fg }}>
            Vorschau
          </span>{" "}
          Auf dem Handy steht: «Nimm dir ein Leuchtband in {color.name}.»
        </p>
      )}
      {!parsed.ok && digits !== "" && <p className="text-sm text-gold-soft">{reasonText(parsed.reason)}</p>}
    </div>
  );
}
