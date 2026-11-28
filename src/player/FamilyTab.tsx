import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { FamilyBlock } from "../ui/FamilyBlock";
import { Overlay } from "../ui/Overlay";

type Me = NonNullable<FunctionReturnType<typeof api.players.me>>;

/** FR-19/20/21: own family, points, members (no individual points), family feed, rename, Tschüss. */
export function FamilyTab({ sessionToken, me }: { sessionToken: string; me: Me }) {
  const leave = useMutation(api.players.leave);
  const { run, pending, error } = useRun();
  const [renaming, setRenaming] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pt-6">
      {me.family && (
        <FamilyBlock colorKey={me.family.colorKey}>
          <p className="text-3xl font-bold leading-tight">{familyLabel(me.family.name)}</p>
          <p className="mt-3 text-xl">Familienpunkte: {me.family.points}</p>
          <button
            onClick={() => setRenaming(true)}
            className="mt-4 min-h-12 rounded-xl border-2 border-current px-4 text-lg font-bold"
          >
            Umbenennen
          </button>
        </FamilyBlock>
      )}
      <p className="text-xl">
        {me.name}, deine Punkte: <strong>{me.points}</strong>
      </p>

      <section>
        <h2 className="mb-2 text-xl font-bold text-gold">Mitglieder</h2>
        <ul className="flex flex-col gap-1 text-lg">
          {me.members.map((m) => (
            <li key={m.playerId} className={m.gone ? "opacity-60" : ""}>
              {m.name}
              {m.isMe && " (du)"}
              {m.gone && " – ist gegangen"}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-bold text-gold">Was bei euch läuft</h2>
        {me.feed.length === 0 ? (
          <p className="text-lg opacity-80">Noch nichts passiert.</p>
        ) : (
          <ul className="flex flex-col gap-3 text-lg">
            {me.feed.map((f) => (
              <li key={f.feedId} className="rounded-xl bg-pine-light px-4 py-3">
                {f.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      {me.status === "active" && (
        <div className="mt-6 pb-4">
          {error && <p role="alert">{error}</p>}
          <Button variant="ghost" onClick={() => setConfirmLeave(true)}>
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
          <p className="text-xl">Deine Punkte bleiben deiner Familie. Niemand kann dich mehr herausfordern.</p>
          <p className="text-xl">Wenn du doch bleibst: Scanne einfach wieder deine Karte.</p>
        </ConfirmDialog>
      )}
      {renaming && me.family && (
        <RenameSheet sessionToken={sessionToken} current={me.family.name} onClose={() => setRenaming(false)} />
      )}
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
    <Overlay label="Familie umbenennen">
      <form onSubmit={submit} className="flex flex-1 flex-col gap-5">
        <h2 className="text-3xl font-bold text-gold">Familie umbenennen</h2>
        <p className="text-lg">Alle sehen den neuen Namen, auch auf dem Fernseher.</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          className="min-h-14 rounded-2xl border-2 border-cream/40 bg-pine-light px-4 text-xl text-cream outline-none focus:border-gold"
        />
        {error && <p role="alert">{error}</p>}
        <div className="mt-auto flex flex-col gap-3">
          <Button type="submit" pending={pending} disabled={!name.trim()}>
            Speichern
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Zurück
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
