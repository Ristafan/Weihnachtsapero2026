import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { familyColor, familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { Button } from "../ui/Button";
import { Overlay } from "../ui/Overlay";
import { PaeckliBox } from "../ui/PaeckliBox";

type List = NonNullable<FunctionReturnType<typeof api.challenge.list>>;
type Offer = Extract<FunctionReturnType<typeof api.challenge.createOffer>, { ok: true }>;

const PHASE_HINT: Record<string, string> = {
  LOBBY: "Das Spiel startet bald. Dann kannst du hier herausfordern.",
  COUNTDOWN: "Keine neuen Herausforderungen mehr – gleich kommt die Familienrunde.",
  FAMILIENRUNDE: "Die Familienrunde läuft.",
  FINISHED: "Das Spiel ist vorbei.",
};

/** FR-22–25: other families (collapsible), members as available / grey / busy. */
export function ChallengeTab({ sessionToken }: { sessionToken: string }) {
  const list = useQuery(api.challenge.list, { sessionToken });
  const createOffer = useMutation(api.challenge.createOffer);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [offer, setOffer] = useState<{ offer: Offer; targetName: string } | null>(null);
  const { run, pending, error } = useRun();

  if (!list) return <p className="px-5 pt-6 text-xl">Wird geladen …</p>;

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function challenge(targetId: Id<"players">, targetName: string) {
    const result = await run(() => createOffer({ sessionToken, targetId }));
    if (result?.ok) setOffer({ offer: result, targetName });
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-6">
      {!list.canChallenge && PHASE_HINT[list.phase] && <p className="text-lg">{PHASE_HINT[list.phase]}</p>}
      {error && (
        <p role="alert" className="rounded-2xl bg-cream px-4 py-3 text-lg font-semibold text-pine">
          {error}
        </p>
      )}
      {list.families.map((family) => (
        <FamilySection
          key={family.familyId}
          family={family}
          open={expanded.has(family.familyId)}
          onToggle={() => toggle(family.familyId)}
          canChallenge={list.canChallenge && !pending}
          onChallenge={challenge}
        />
      ))}
      {offer && (
        <OfferSheet
          sessionToken={sessionToken}
          offer={offer.offer}
          targetName={offer.targetName}
          onClose={() => setOffer(null)}
        />
      )}
    </div>
  );
}

function FamilySection(props: {
  family: List["families"][number];
  open: boolean;
  onToggle: () => void;
  canChallenge: boolean;
  onChallenge: (targetId: Id<"players">, name: string) => void;
}) {
  const { family } = props;
  const color = familyColor(family.colorKey);
  return (
    <section className="overflow-hidden rounded-2xl bg-pine-light">
      <button
        onClick={props.onToggle}
        aria-expanded={props.open}
        className="flex min-h-16 w-full items-center gap-3 px-4 text-left"
      >
        <span className="h-6 w-6 shrink-0 rounded-full" style={{ backgroundColor: color.hex }} aria-hidden="true" />
        <span className="flex-1 text-xl font-bold">{familyLabel(family.name)}</span>
        {family.round >= 2 && <span className="rounded-full bg-gold px-3 py-1 font-bold text-pine">Runde {family.round}</span>}
        <span className="text-base">{props.open ? "Zuklappen" : "Zeigen"}</span>
      </button>
      {props.open && (
        <ul className="flex flex-col gap-2 px-4 pb-4">
          {family.members.length === 0 && <li className="text-lg opacity-80">Noch niemand da.</li>}
          {family.members.map((m) => {
            const tappable = m.state === "available" && props.canChallenge;
            return (
              <li key={m.playerId}>
                <button
                  disabled={!tappable}
                  onClick={() => props.onChallenge(m.playerId, m.name)}
                  className={`flex min-h-14 w-full items-center justify-between rounded-xl px-4 text-left text-xl ${
                    m.state === "available" ? "bg-cream font-bold text-pine" : "bg-pine text-cream/60"
                  } disabled:cursor-not-allowed`}
                >
                  <span>{m.name}</span>
                  {m.state === "busy" && <span className="text-base">spielt gerade</span>}
                  {m.state === "grey" && <span className="text-base">schon gespielt</span>}
                  {m.state === "available" && props.canChallenge && <span className="text-base">Herausfordern</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** FR-25/28: pick one of the 3 Päckli → request. The waiting overlay takes over on success. */
function OfferSheet(props: { sessionToken: string; offer: Offer; targetName: string; onClose: () => void }) {
  const request = useMutation(api.encounters.request);
  const { run, pending, error } = useRun();

  async function pick(paeckliId: Id<"paeckli">) {
    const result = await run(() =>
      request({ sessionToken: props.sessionToken, offerId: props.offer.offerId, paeckliId }),
    );
    if (result?.ok) props.onClose();
  }

  return (
    <Overlay label={`Päckli für ${props.targetName}`}>
      <h2 className="text-3xl font-bold leading-tight text-gold">Wähle ein Päckli für {props.targetName}</h2>
      {error && (
        <p role="alert" className="rounded-2xl bg-cream px-4 py-3 text-lg font-semibold text-pine">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {props.offer.paeckli.map((p) => (
          <button
            key={p.paeckliId}
            disabled={pending}
            onClick={() => pick(p.paeckliId)}
            className="rounded-2xl border-2 border-cream/30 bg-pine-light p-4 disabled:opacity-50"
          >
            <PaeckliBox paeckli={p} />
          </button>
        ))}
      </div>
      <div className="mt-auto">
        <Button variant="ghost" onClick={props.onClose}>
          Zurück
        </Button>
      </div>
    </Overlay>
  );
}
