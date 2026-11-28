import type { ReactNode } from "react";
import { familyColor } from "../lib/format";

/**
 * Hero block in the family color with contrast-checked text and a subtle
 * diagonal sheen, so a flat color reads as a "card", not a paint swatch.
 */
export function FamilyBlock({ colorKey, children, className = "" }: { colorKey: string; children: ReactNode; className?: string }) {
  const color = familyColor(colorKey);
  return (
    <section
      className={`relative overflow-hidden rounded-[var(--radius-card)] px-5 py-6 ${className}`}
      style={{
        backgroundColor: color.hex,
        color: color.fg,
        backgroundImage: "linear-gradient(135deg, rgb(255 255 255 / 0.18), transparent 45%, rgb(0 0 0 / 0.12))",
        boxShadow: "0 10px 30px -12px rgb(0 0 0 / 0.5)",
      }}
    >
      {children}
    </section>
  );
}
