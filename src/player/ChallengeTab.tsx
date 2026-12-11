import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { familyColor, familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { Animal, type AgeGroup } from "../ui/Animal";
import { Button } from "../ui/Button";
import { ChevronIcon } from "../ui/Icons";
import { Overlay } from "../ui/Overlay";
import { GiftBox, PaeckliBox } from "../ui/PaeckliBox";
import { Notice } from "../ui/Section";
import type { Me } from "./PlayerApp";

export type ChallengeList = NonNullable<FunctionReturnType<typeof api.challenge.list>>;
type Offer = Extract<FunctionReturnType<typeof api.challenge.createOffer>, { ok: true }>;
type Target = { playerId: Id<"players">; name: string; familyName: string; colorKey: string; photoUrl: string | null; ageGroup?: AgeGroup };

const PHASE_HINT: Record<string, string> = {
  LOBBY: "Das Spiel startet bald. Dann kannst du hier herausfordern.",
  COUNTDOWN: "Keine neuen Herausforderungen mehr – gleich kommt die Familienrunde.",
  FAMILIENRUNDE: "Die Familienrunde läuft.",
  FINISHED: "Das Spiel ist vorbei.",
};

/** FR-22–25: data container. */
export function ChallengeTab({ sessionToken }: { sessionToken: string; me: Me }) {
  const list = useQuery(api.challenge.list, { sessionToken });
  const createOffer = useMutation(api.challenge.createOffer);
  const [offer, setOffer] = useState<{ offer: Offer; target: Target } | null>(null);
  const { run, pending, error } = useRun();

  if (!list) return <p className="px-4 pt-6 text-xl opacity-80">Wird geladen …</p>;

  async function challenge(target: Target) {
    const result = await run(() => createOffer({ sessionToken, targetId: target.playerId }));
    if (result?.ok) setOffer({ offer: result, target });
  }

  return (
    <>
      <ChallengeView list={list} busy={pending} error={error} onChallenge={challenge} />
      {offer && <OfferSheet sessionToken={sessionToken} offer={offer.offer} target={offer.target} onClose={() => setOffer(null)} />}
    </>
  );
}

/** Presentational: other families as cards, members as character tiles. */
export function ChallengeView(props: {
  list: ChallengeList;
  busy?: boolean;
  error?: string | null;
  onChallenge: (target: Target) => void;
}) {
  const { list } = props;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pt-4">
      <div>
        <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight">Wen forderst du heraus?</h1>
        <p className="mt-1 text-base opacity-75">
          {list.canChallenge ? "Tippe auf eine Person. Erst reden, dann tippen." : (PHASE_HINT[list.phase] ?? "Gerade nicht möglich.")}
        </p>
      </div>
      {list.canChallenge && list.generationHint && (
        <Notice>
          Zuletzt hast du mit {list.generationHint.lastOpponentName} gespielt. Jetzt ist jemand aus einer anderen Generation dran.
        </Notice>
      )}
      {props.error && <Notice tone="error">{props.error}</Notice>}

      {list.families.map((family) => {
        const color = familyColor(family.colorKey);
        const open = !collapsed.has(family.familyId);
        const available = family.members.filter((m) => m.state === "available").length;
        return (
          <section key={family.familyId} className="card overflow-hidden">
            <button
              onClick={() => toggle(family.familyId)}
              aria-expanded={open}
              className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
              style={{ boxShadow: `inset 5px 0 0 ${color.hex}` }}
            >
              <div className="min-w-0 flex-1">
                <p className="font-display truncate text-xl font-bold leading-tight">{familyLabel(family.name)}</p>
                <p className="text-sm opacity-70">
                  {family.members.length === 0 ? "Noch niemand da" : `${available} von ${family.members.length} verfügbar`}
                </p>
              </div>
              {family.round >= 2 && (
                <span className="font-display rounded-lg bg-gold px-2.5 py-1 text-sm font-bold text-pine-deep">Runde {family.round}</span>
              )}
              <ChevronIcon open={open} />
            </button>

            {open && family.members.length > 0 && (
              <ul className="grid grid-cols-3 gap-2 px-3 pb-3">
                {family.members.map((m) => {
                  const tappable = m.state === "available" && list.canChallenge && !props.busy;
                  return (
                    <li key={m.playerId}>
                      <button
                        disabled={!tappable}
                        onClick={() =>
                          props.onChallenge({ playerId: m.playerId, name: m.name, familyName: family.name, colorKey: family.colorKey, photoUrl: m.photoUrl, ageGroup: m.ageGroup })
                        }
                        className={`flex w-full flex-col items-center rounded-xl px-1 pb-2 pt-1 transition ${
                          m.state === "available"
                            ? "bg-pine-raised ring-1 ring-cream/15 active:scale-[0.97] enabled:active:bg-cream/15"
                            : "bg-pine-deep/40"
                        }`}
                      >
                        <div className={m.state === "available" ? "" : "opacity-40 grayscale-[60%]"}>
                          <Animal seed={m.playerId} sweater={color.hex} size={54} bust photoUrl={m.photoUrl} age={m.ageGroup} />
                        </div>
                        <span className="mt-0.5 w-full truncate text-center text-base font-bold leading-tight">{m.name}</span>
                        <span
                          className={`mt-1 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            m.state === "available" && list.canChallenge
                              ? "bg-gold text-pine-deep"
                              : m.state === "busy"
                                ? "bg-paeckli-red/80 text-white"
                                : "bg-cream/10 text-cream/70"
                          }`}
                        >
                          {m.state === "busy" ? "spielt" : m.state === "grey" ? "gespielt" : m.state === "generation" ? "später" : "frei"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** FR-25/28: pick one of the 3 Päckli → request. The waiting overlay takes over on success. */
function OfferSheet(props: { sessionToken: string; offer: Offer; target: Target; onClose: () => void }) {
  const request = useMutation(api.encounters.request);
  const { run, pending, error } = useRun();
  const color = familyColor(props.target.colorKey);

  async function pick(paeckliId: Id<"paeckli">) {
    const result = await run(() => request({ sessionToken: props.sessionToken, offerId: props.offer.offerId, paeckliId }));
    if (result?.ok) props.onClose();
  }

  return (
    <Overlay label={`Päckli für ${props.target.name}`}>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-pine-light">
          <Animal seed={props.target.playerId} sweater={color.hex} size={58} bust photoUrl={props.target.photoUrl} age={props.target.ageGroup} />
        </div>
        <div className="min-w-0">
          <p className="eyebrow">Herausforderung an</p>
          <p className="font-display truncate text-2xl font-bold leading-tight">{props.target.name}</p>
          <p className="truncate text-sm opacity-75">{familyLabel(props.target.familyName)}</p>
        </div>
      </div>
      <h2 className="text-[1.75rem] font-extrabold leading-tight tracking-tight">Wähle ein Päckli</h2>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-col gap-3">
        {props.offer.paeckli.map((p) => (
          <button
            key={p.paeckliId}
            disabled={pending}
            onClick={() => pick(p.paeckliId)}
            className="card p-3 text-left transition active:scale-[0.98] disabled:opacity-50"
          >
            <PaeckliBox paeckli={p} />
          </button>
        ))}
      </div>
      {props.offer.paeckli.every((p) => p.color === "green") && (
        <p className="flex items-center gap-2 text-sm opacity-70">
          <GiftBox color="red" className="h-6 w-6 shrink-0" /> Rote Duelle gibt es nur, wenn beide Familien schon gepunktet haben und die
          andere nicht hinter euch liegt.
        </p>
      )}
      <div className="mt-auto">
        <Button variant="ghost" onClick={props.onClose}>
          Zurück
        </Button>
      </div>
    </Overlay>
  );
}
