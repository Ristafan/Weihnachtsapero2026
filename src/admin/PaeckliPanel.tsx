import { useMutation, useQuery } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { useState, type ChangeEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import sample from "../../scripts/paeckli.sample.json";
import { reasonText, valueText } from "../lib/format";
import { prepareLargePhoto } from "../lib/photo";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { PaeckliEditForm } from "./PaeckliEditForm";

type Input = FunctionArgs<typeof api.paeckli.importJson>["paeckli"][number];

const FIELDS = [
  "id", "color", "topic", "value", "title", "instructions", "location", "requiresAnswer",
  "answerPrompt", "feedSuccess", "feedFail", "feedWin", "maxUses", "enabled",
  "goal", "material", "solution", "pinned", "oncePerPlayer", "exclusive",
] as const;

/** Keeps only the fields of spec §6, so extra notes in the file don't break the import. */
function toInput(raw: unknown): Input[] {
  if (!Array.isArray(raw)) throw new Error("Die Datei muss eine JSON-Liste [ … ] sein.");
  return raw.map((item, i) => {
    if (typeof item !== "object" || item === null) throw new Error(`Eintrag ${i + 1} ist kein Objekt.`);
    const picked: Record<string, unknown> = {};
    for (const key of FIELDS) if (key in item) picked[key] = (item as Record<string, unknown>)[key];
    return picked as Input;
  });
}

/** FR-53: import from JSON, list, edit, delete, enable/disable, usage counts. */
export function PaeckliPanel({ adminToken }: { adminToken: string }) {
  const list = useQuery(api.paeckli.list, { adminToken });
  const importJson = useMutation(api.paeckli.importJson);
  const setEnabled = useMutation(api.paeckli.setEnabled);
  const generatePhotoUploadUrl = useMutation(api.paeckli.generatePhotoUploadUrl);
  const setPhoto = useMutation(api.paeckli.setPhoto);
  const removePhoto = useMutation(api.paeckli.removePhoto);
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [showList, setShowList] = useState(false);
  const removePaeckli = useMutation(api.paeckli.remove);
  const [editing, setEditing] = useState<Id<"paeckli"> | null>(null);
  const [toDelete, setToDelete] = useState<Id<"paeckli"> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rowMessage, setRowMessage] = useState<{ id: Id<"paeckli">; text: string } | null>(null);
  const deleteTarget = list?.find((p) => p.paeckliId === toDelete);

  async function confirmDelete(paeckliId: Id<"paeckli">) {
    setDeleting(true);
    setRowMessage(null);
    try {
      const result = await removePaeckli({ adminToken, paeckliId });
      if (!result.ok) setRowMessage({ id: paeckliId, text: reasonText(result.reason) });
    } catch {
      setRowMessage({ id: paeckliId, text: reasonText("unknown") });
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  async function upload(raw: unknown) {
    setPending(true);
    setMessage(null);
    try {
      const result = await importJson({ adminToken, paeckli: toInput(raw) });
      setMessage(result.ok ? [`${result.inserted} neu, ${result.updated} aktualisiert.`] : result.problems);
    } catch (e) {
      setMessage(["Die Datei passt nicht zum Päckli-Format.", e instanceof Error ? e.message : String(e)]);
    } finally {
      setPending(false);
    }
  }

  /** Resizes on this device, uploads, then attaches the file to the Päckli. */
  async function onPhoto(paeckliId: Id<"paeckli">, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(paeckliId);
    setMessage(null);
    try {
      let blob: Blob;
      try {
        blob = await prepareLargePhoto(file);
      } catch {
        setMessage(["Dieses Bild können wir nicht lesen."]);
        return;
      }
      const { uploadUrl } = await generatePhotoUploadUrl({ adminToken });
      const response = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (!response.ok) {
        setMessage(["Hochladen hat nicht geklappt. Bitte nochmals versuchen."]);
        return;
      }
      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      const saved = await setPhoto({ adminToken, paeckliId, storageId });
      setMessage([saved.ok ? "Foto gespeichert." : "Dieses Bild können wir nicht verwenden."]);
    } finally {
      setPhotoBusy(null);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await upload(JSON.parse(await file.text()));
    } catch {
      setMessage(["Die Datei ist kein gültiges JSON."]);
    }
  }

  const green = list?.filter((p) => p.color === "green").length ?? 0;
  const red = list?.filter((p) => p.color === "red").length ?? 0;
  const enabled = list?.filter((p) => p.enabled).length ?? 0;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-cream/15 bg-pine-deep/70 p-4">
      <h2 className="text-xl font-bold">Päckli</h2>
      <p>
        {green} grün, {red} rot, davon {enabled} aktiv.
      </p>
      <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-2xl bg-gold px-5 text-xl font-bold text-pine">
        {pending ? "Einen Moment …" : "JSON-Datei importieren"}
        <input type="file" accept="application/json,.json" className="sr-only" disabled={pending} onChange={onFile} />
      </label>
      <button
        disabled={pending}
        onClick={() => upload(sample)}
        className="min-h-12 rounded-2xl border-2 border-cream/40 px-4 text-lg font-bold"
      >
        Beispiel-Päckli laden (zum Testen)
      </button>
      {message && (
        <ul role="status" className="rounded-2xl bg-cream px-4 py-3 text-base text-pine">
          {message.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}

      {list && list.length > 0 && (
        <button className="min-h-12 self-start underline" onClick={() => setShowList((s) => !s)}>
          {showList ? "Liste zuklappen" : "Liste zeigen"}
        </button>
      )}
      {showList && list && (
        <ul className="flex flex-col gap-2">
          {list.map((p) => (
            <li key={p.paeckliId} className="flex flex-col gap-3 rounded-xl bg-pine p-3">
              <div className={`flex flex-wrap items-center gap-3 ${p.enabled ? "" : "opacity-50"}`}>
              <span
                className="h-5 w-5 shrink-0 rounded"
                style={{ backgroundColor: p.color === "red" ? "var(--color-paeckli-red)" : "var(--color-paeckli-green)" }}
                aria-label={p.color === "red" ? "rot" : "grün"}
              />
              <span className="min-w-60 flex-1 text-base">
                <strong>{p.title}</strong> · {p.topic} · {valueText(p.color, p.value)}
                {p.location && ` · ${p.location}`}
                <br />
                {p.material && `Material: ${p.material} · `}
                {p.useCount}× gespielt{p.maxUses !== null && ` von max. ${p.maxUses}`}
                {p.flags.length > 0 && ` · ${p.flags.join(", ")}`}
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  {p.photoUrl && <img src={p.photoUrl} alt="" className="h-16 w-16 rounded-lg object-cover" />}
                  <label className="flex min-h-12 cursor-pointer items-center rounded-xl border-2 border-cream/40 px-3 text-base font-bold">
                    {photoBusy === p.paeckliId ? "Einen Moment …" : p.photoUrl ? "Foto ersetzen" : "Foto hinzufügen"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={photoBusy !== null}
                      onChange={(e) => onPhoto(p.paeckliId, e)}
                    />
                  </label>
                  {p.photoUrl && (
                    <button
                      disabled={photoBusy !== null}
                      onClick={() => removePhoto({ adminToken, paeckliId: p.paeckliId })}
                      className="min-h-12 rounded-xl border-2 border-cream/40 px-3 text-base font-bold"
                    >
                      Foto entfernen
                    </button>
                  )}
                </span>
              </span>
              <button
                onClick={() => setEnabled({ adminToken, paeckliId: p.paeckliId, enabled: !p.enabled })}
                className="min-h-12 rounded-xl border-2 border-cream/40 px-3 text-base font-bold"
              >
                {p.enabled ? "Deaktivieren" : "Aktivieren"}
              </button>
              </div>
              {rowMessage?.id === p.paeckliId && (
                <p role="status" className="rounded-xl bg-cream px-4 py-2 text-base text-pine">
                  {rowMessage.text}
                </p>
              )}
              {editing === p.paeckliId ? (
                <PaeckliEditForm
                  adminToken={adminToken}
                  paeckli={p}
                  onClose={(saved) => {
                    setEditing(null);
                    setRowMessage(saved ? { id: p.paeckliId, text: "Gespeichert." } : null);
                  }}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    // One form at a time, so unsaved changes don't vanish by opening another.
                    disabled={editing !== null}
                    onClick={() => {
                      setRowMessage(null);
                      setEditing(p.paeckliId);
                    }}
                    className="min-h-12 rounded-xl border-2 border-cream/40 px-3 text-base font-bold disabled:opacity-40"
                  >
                    Bearbeiten
                  </button>
                  <button
                    onClick={() => setToDelete(p.paeckliId)}
                    className="min-h-12 rounded-xl border-2 border-cream/40 px-3 text-base font-bold"
                  >
                    Löschen
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleteTarget && (
        <ConfirmDialog
          title={`«${deleteTarget.title}» löschen?`}
          confirmLabel="Ja, löschen"
          pending={deleting}
          onConfirm={() => confirmDelete(deleteTarget.paeckliId)}
          onCancel={() => setToDelete(null)}
        >
          <p>Das Päckli und sein Foto sind danach weg. Das geht nicht rückgängig.</p>
          {deleteTarget.useCount > 0 && (
            <p>
              Es wurde schon {deleteTarget.useCount}× gespielt. Die Punkte bleiben, aber in den Begegnungen steht dann «?» statt des
              Titels, und in der Analytik fehlt es. Willst du es nur nicht mehr anbieten, tippe besser auf «Deaktivieren».
            </p>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
