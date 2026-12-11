import { useMutation } from "convex/react";
import { useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { uploadPhoto } from "../lib/photo";
import { Animal, type AgeGroup } from "../ui/Animal";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Overlay";

/**
 * FR-57: add, replace or remove the own profile photo. The photo replaces the
 * animal's head everywhere (family photo, chat, challenge list, TV).
 */
export function PhotoSheet(props: {
  sessionToken: string;
  playerId: string;
  photoUrl: string | null;
  age?: AgeGroup | null;
  sweater: string;
  onClose: () => void;
}) {
  const generateUploadUrl = useMutation(api.photos.generateUploadUrl);
  const setMine = useMutation(api.photos.setMine);
  const removeMine = useMutation(api.photos.removeMine);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy("upload");
    setError(null);
    try {
      const problem = await uploadPhoto(
        file,
        () => generateUploadUrl({ sessionToken: props.sessionToken }),
        (storageId, cutout) => setMine({ sessionToken: props.sessionToken, storageId: storageId as Id<"_storage">, cutout }),
      );
      if (problem) setError(problem);
      else props.onClose();
    } catch {
      setError("Hochladen hat nicht geklappt. Bitte nochmals versuchen.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    setError(null);
    try {
      await removeMine({ sessionToken: props.sessionToken });
      props.onClose();
    } catch {
      setError("Das hat nicht geklappt. Bitte nochmals versuchen.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet label="Dein Foto">
      <div className="flex items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-pine">
          <Animal seed={props.playerId} sweater={props.sweater} photoUrl={props.photoUrl} age={props.age} size={84} bust />
        </div>
        <div>
          <h2 className="text-[1.65rem] font-extrabold leading-tight tracking-tight">Dein Foto</h2>
          <p className="text-base leading-snug text-pine/75">Freiwillig. Statt deines Tiers sehen dann alle dein Gesicht.</p>
        </div>
      </div>
      <p className="text-base leading-snug">
        Dein Profilfoto erscheint in der App, auf dem TV und in deinem Rückblick. Du kannst es auch überspringen.{" "}
        <a href="/datenschutz" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          Datenschutzhinweis
        </a>
      </p>
      {busy === "upload" && (
        <p role="status" className="text-base font-semibold">
          Wir suchen dein Gesicht und schneiden es aus. Das dauert einen Moment.
        </p>
      )}
      {error && <p role="alert" className="font-semibold text-paeckli-red">{error}</p>}

      {/* No `capture`: phones then offer both "take photo" and "choose from library". */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void onFile(file);
        }}
      />
      <Button pending={busy === "upload"} disabled={busy !== null} onClick={() => input.current?.click()}>
        {props.photoUrl ? "Anderes Foto wählen" : "Foto wählen"}
      </Button>
      {props.photoUrl && (
        <button
          onClick={remove}
          disabled={busy !== null}
          className="font-display min-h-14 w-full rounded-xl text-xl font-bold text-pine-deep ring-1 ring-inset ring-pine/25 disabled:opacity-45"
        >
          {busy === "remove" ? "Einen Moment …" : "Foto entfernen, Tier zeigen"}
        </button>
      )}
      <button
        onClick={props.onClose}
        disabled={busy !== null}
        className="font-display min-h-14 w-full rounded-xl text-xl font-bold text-pine-deep ring-1 ring-inset ring-pine/25"
      >
        Zurück
      </button>
    </Sheet>
  );
}
