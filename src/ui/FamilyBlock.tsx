import type { ReactNode } from "react";
import { familyColor } from "../lib/format";

/** Full-width block in the family color with contrast-checked text. */
export function FamilyBlock({ colorKey, children }: { colorKey: string; children: ReactNode }) {
  const color = familyColor(colorKey);
  return (
    <section className="rounded-3xl px-6 py-8" style={{ backgroundColor: color.hex, color: color.fg }}>
      {children}
    </section>
  );
}
