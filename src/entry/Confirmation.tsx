import { useNavigate } from "react-router";
import { familyColor, familyLabel } from "../lib/format";
import { Button } from "../ui/Button";
import { FamilyBlock } from "../ui/FamilyBlock";
import type { Registered } from "./Register";

/** FR-9: full-width block in the family color. */
export function Confirmation({ registered }: { registered: Registered }) {
  const navigate = useNavigate();
  const { family } = registered;
  return (
    <>
      <p className="text-2xl">Hallo {registered.playerName}!</p>
      <FamilyBlock colorKey={family.colorKey}>
        <p className="text-3xl font-bold leading-tight">Du bist in {familyLabel(family.name)}</p>
        <p className="mt-4 text-xl">Nimm dir ein Leuchtband in {familyColor(family.colorKey).name}.</p>
      </FamilyBlock>
      <Button onClick={() => navigate("/", { replace: true })}>Weiter</Button>
    </>
  );
}
