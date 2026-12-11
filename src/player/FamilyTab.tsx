import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { familyColor, familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { FamilyBlock } from "../ui/FamilyBlock";
import { Animal } from "../ui/Animal";
import { FamilyPhoto } from "../ui/FamilyPhoto";
import { PencilIcon } from "../ui/Icons";
import { Sheet } from "../ui/Overlay";
import { Notice, Section } from "../ui/Section";
import { FamilyFeed, type FeedItem } from "./FamilyChat";
import { QuizCard } from "./QuizCard";
import type { Me } from "./PlayerApp";

/** FR-19/20/21: own family hero, family photo, family chat, rename, Tschüss. */
export function FamilyTab({ sessionToken, me, previewFeed }: { sessionToken: string; me: Me; previewFeed?: FeedItem[] }) {
  const leave = useMutation(api.players.leave);
  const { run, pending, error } = useRun();
  const [renaming, setRenaming] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const color = me.family ? familyColor(me.family.colorKey) : null;
  const present = me.members.filter((m) => !m.gone).length;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pt-4">
      {me.family && (
        <FamilyBlock colorKey={me.family.colorKey}>
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.14em] opacity-75">Deine Familie</p>
            <button
              onClick={() => setRenaming(true)}
              className="-mr-1 -mt-1 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 ring-inset ring-current/40"
            >
              <PencilIcon /> Umbenennen
            </button>
          </div>
          <p className="font-display mt-1 text-[2.1rem] font-extrabold leading-[1.02] tracking-tight">{familyLabel(me.family.name)}</p>
          <div className="mt-5 flex items-end gap-6">
            <div>
              <p className="font-display tabular text-5xl font-extrabold leading-none">{me.family.points}</p>
              <p className="mt-1 text-sm font-semibold opacity-80">Familienpunkte</p>
            </div>
            <div>
              <p className="font-display tabular text-3xl font-bold leading-none">{present}</p>
              <p className="mt-1 text-sm font-semibold opacity-80">{present === 1 ? "Mitglied" : "Mitglieder"}</p>
            </div>
          </div>
        </FamilyBlock>
      )}

      {/* FR-44a: quiz questions during the last Familienrunde game. */}
      {!previewFeed && <QuizCard sessionToken={sessionToken} />}

      {me.isLeader && me.status === "active" && (
        // FR-36a: the leader sees it on their own page.
        <div className="card flex items-center gap-3 border-2 border-gold p-3" role="status">
          <div className="flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-gold/20">
            <Animal seed={me.playerId} sweater={color?.hex ?? "#2F6FDB"} size={56} bust hat photoUrl={me.photoUrl} age={me.ageGroup} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-xl font-extrabold leading-tight text-gold">Du bist in Führung!</p>
            <p className="text-base leading-snug opacity-85">Du hast die meisten Punkte und trägst die Weihnachtsmütze.</p>
          </div>
        </div>
      )}

      <Section label="Familienfoto" flush>
        <div
          className="px-2 pb-3 pt-4"
          style={{ background: color ? `radial-gradient(ellipse at 50% 100%, ${color.hex}33, transparent 70%)` : undefined }}
        >
          <FamilyPhoto members={me.members} color={color?.hex ?? "#2F6FDB"} />
        </div>
      </Section>

      <Section label="Was bei euch läuft">
        <FamilyFeed sessionToken={sessionToken} preview={previewFeed} />
      </Section>

      {me.status === "active" && (
        <div className="mt-2 flex flex-col gap-2 pb-2">
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="danger" className="text-lg" onClick={() => setConfirmLeave(true)}>
            Tschüss – ich gehe nach Hause
          </Button>
        </div>
      )}

      {confirmLeave && (
        <ConfirmDialog
          title="Wirklich gehen?"
          confirmLabel="Ja, Tschüss"
          pending={pending}
          onConfirm={async () => {
            await run(() => leave({ sessionToken }));
            setConfirmLeave(false);
          }}
          onCancel={() => setConfirmLeave(false)}
        >
          <p>Deine Punkte bleiben deiner Familie. Niemand kann dich mehr herausfordern.</p>
          <p>Wenn du doch bleibst: Scanne einfach wieder deine Karte.</p>
        </ConfirmDialog>
      )}
      {renaming && me.family && <RenameSheet sessionToken={sessionToken} current={me.family.name} onClose={() => setRenaming(false)} />}
    </div>
  );
}

function RenameSheet({ sessionToken, current, onClose }: { sessionToken: string; current: string; onClose: () => void }) {
  const rename = useMutation(api.families.rename);
  const { run, pending, error } = useRun();
  const [name, setName] = useState(current);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const result = await run(() => rename({ sessionToken, name }));
    if (result?.ok) onClose();
  }

  return (
    <Sheet label="Familie umbenennen">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="text-[1.65rem] font-extrabold leading-tight tracking-tight">Familie umbenennen</h2>
        <p className="text-lg">Alle sehen den neuen Namen, auch auf dem Fernseher.</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          className="min-h-14 rounded-xl border-2 border-pine/25 bg-white px-4 text-xl text-pine-deep outline-none focus:border-gold"
        />
        {error && <p role="alert" className="font-semibold text-paeckli-red">{error}</p>}
        <Button type="submit" pending={pending} disabled={!name.trim()}>
          Speichern
        </Button>
        <button
          type="button"
          onClick={onClose}
          className="font-display min-h-14 w-full rounded-xl text-xl font-bold ring-1 ring-inset ring-pine/25"
        >
          Zurück
        </button>
      </form>
    </Sheet>
  );
}
