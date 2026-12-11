import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { reasonText } from "../lib/format";
import { inputClass, smallButton, smallPrimary } from "./styles";

type Paeckli = FunctionReturnType<typeof api.paeckli.list>[number];
type Fields = Paeckli["fields"];
type TextKey = { [K in keyof Fields]: Fields[K] extends string | null ? K : never }[keyof Fields];
type FlagKey = "requiresAnswer" | "pinned" | "oncePerPlayer" | "exclusive";

/** FR-53: edit every field of one Päckli. Starts from the values at opening time. */
export function PaeckliEditForm({ adminToken, paeckli, onClose }: { adminToken: string; paeckli: Paeckli; onClose: (saved: boolean) => void }) {
  const update = useMutation(api.paeckli.update);
  const [f, setF] = useState<Fields>(paeckli.fields);
  const [value, setValue] = useState(String(paeckli.fields.value));
  const [maxUses, setMaxUses] = useState(paeckli.fields.maxUses === null ? "" : String(paeckli.fields.maxUses));
  const [pending, setPending] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setProblems([]);
    try {
      const result = await update({
        adminToken,
        paeckliId: paeckli.paeckliId,
        fields: {
          ...f,
          value: Number(value),
          maxUses: maxUses.trim() ? Number(maxUses) : null,
          feedWin: f.color === "red" ? f.feedWin : null,
        },
      });
      if (result.ok) onClose(true);
      else setProblems(result.problems ?? [reasonText(result.reason)]);
    } catch {
      setProblems([reasonText("unknown")]);
    } finally {
      setPending(false);
    }
  }

  const text = (key: TextKey, label: string, options: { rows?: number; required?: boolean; hint?: string } = {}) => {
    const props = {
      value: f[key] ?? "",
      required: options.required,
      onChange: (e: { target: { value: string } }) => setF((old) => ({ ...old, [key]: e.target.value })),
      className: `${inputClass} w-full ${options.rows ? "py-2" : ""}`,
    };
    return (
      <Field label={label} hint={options.hint}>
        {options.rows ? <textarea rows={options.rows} {...props} /> : <input {...props} />}
      </Field>
    );
  };

  const flag = (key: FlagKey, label: string) => (
    <label className="flex min-h-12 items-center gap-3">
      <input
        type="checkbox"
        checked={f[key]}
        onChange={(e) => setF((old) => ({ ...old, [key]: e.target.checked }))}
        className="h-6 w-6 shrink-0 accent-gold"
      />
      {label}
    </label>
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 border-t border-cream/20 pt-3">
      <p className="text-sm opacity-75">
        ID: {paeckli.key}. Änderungen gelten sofort. Importierst du später eine JSON-Datei mit dieser ID, überschreibt sie deine
        Änderungen.
      </p>
      {text("title", "Titel", { required: true })}
      <div className="flex flex-wrap gap-3">
        <Field label="Art">
          <select
            value={f.color}
            onChange={(e) => setF((old) => ({ ...old, color: e.target.value as Fields["color"] }))}
            className={inputClass}
          >
            <option value="green">Grün (Challenge)</option>
            <option value="red">Rot (Duell)</option>
          </select>
        </Field>
        <Field label={f.color === "red" ? "Einsatz (1–10)" : "Punkte (1–10)"}>
          <input type="number" min={1} max={10} step={1} required value={value} onChange={(e) => setValue(e.target.value)} className={`${inputClass} w-28`} />
        </Field>
        <Field label="Höchstens so oft gespielt (leer = unbegrenzt)">
          <input type="number" min={1} step={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className={`${inputClass} w-28`} />
        </Field>
      </div>
      {text("topic", "Thema", { required: true })}
      {text("instructions", "Anleitung", { rows: 5, required: true })}
      {text("goal", "Ziel (wann ist es geschafft oder gewonnen?)", { rows: 2 })}
      {text("location", "Ort")}
      {text("material", "Material")}
      {flag("requiresAnswer", "Die Spieler müssen eine Antwort eintippen")}
      {f.requiresAnswer && text("answerPrompt", "Frage zum Antwortfeld", { required: true })}
      {text("solution", "Lösung (erst nach dem Spiel sichtbar)", { rows: 2 })}
      {flag("pinned", "Immer im Angebot")}
      {flag("oncePerPlayer", "Einmal pro Person")}
      {flag("exclusive", "Nur ein Paar gleichzeitig")}
      {f.color === "green" ? (
        <>
          {text("feedSuccess", "Neuigkeit, wenn geschafft (leer = Standardtext)", {
            rows: 2,
            hint: "Platzhalter: {a} {b} {familyA} {familyB} {value} {title} {answer} {solution}",
          })}
          {text("feedFail", "Neuigkeit, wenn nicht geschafft (leer = Standardtext)", { rows: 2 })}
        </>
      ) : (
        text("feedWin", "Neuigkeit nach dem Duell (leer = Standardtext)", {
          rows: 2,
          hint: "Platzhalter: {winner} {loser} {winnerFamily} {loserFamily} {value} {title} {answer} {solution}",
        })
      )}
      {problems.length > 0 && (
        <ul role="alert" className="rounded-xl bg-cream px-4 py-2 text-base text-pine">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={`${smallPrimary} min-h-12`}>
          {pending ? "Einen Moment …" : "Änderungen speichern"}
        </button>
        <button type="button" disabled={pending} onClick={() => onClose(false)} className={`${smallButton} min-h-12`}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="text-sm opacity-70">{hint}</span>}
    </label>
  );
}
