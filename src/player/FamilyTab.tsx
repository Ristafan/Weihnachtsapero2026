import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { familyLabel } from "../lib/format";
import { FamilyBlock } from "../ui/FamilyBlock";

type Me = NonNullable<FunctionReturnType<typeof api.players.me>>;

/** FR-19: own family (name, points), own points, members without points. Rename, feed and Tschüss follow. */
export function FamilyTab({ me }: { me: Me }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pt-6">
      {me.family && (
        <FamilyBlock colorKey={me.family.colorKey}>
          <p className="text-3xl font-bold leading-tight">{familyLabel(me.family.name)}</p>
          <p className="mt-3 text-xl">Familienpunkte: {me.family.points}</p>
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
    </div>
  );
}
