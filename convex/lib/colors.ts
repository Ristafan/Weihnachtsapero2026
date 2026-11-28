// Family palette (FR-12). Never red or green: those mean Päckli types.
// Adjust the hex values to match the glow bracelets once they are bought.
// Pure data, no Convex imports, so the frontend can import it as well.

export type FamilyColor = {
  key: string;
  /** German display name, used in "Familie {name}" and "Leuchtband in {name}". */
  name: string;
  hex: string;
  /** Contrast-checked text color on top of `hex`. */
  fg: string;
};

const DARK = "#12372A";
const LIGHT = "#FFFFFF";

export const FAMILY_COLORS: readonly FamilyColor[] = [
  { key: "blau", name: "Blau", hex: "#2F6FDB", fg: LIGHT },
  { key: "gelb", name: "Gelb", hex: "#F2C230", fg: DARK },
  { key: "pink", name: "Pink", hex: "#E84A9A", fg: LIGHT },
  { key: "orange", name: "Orange", hex: "#F28A2E", fg: DARK },
  { key: "violett", name: "Violett", hex: "#8A5CD6", fg: LIGHT },
  { key: "tuerkis", name: "Türkis", hex: "#1FB5B0", fg: DARK },
];

export const MIN_FAMILIES = 2;
export const MAX_FAMILIES = FAMILY_COLORS.length;
export const DEFAULT_FAMILY_COUNT = 4;

export function colorByKey(key: string): FamilyColor {
  const color = FAMILY_COLORS.find((c) => c.key === key);
  if (!color) throw new Error(`Unknown family color: ${key}`);
  return color;
}

export function defaultFamilyName(color: FamilyColor): string {
  return `Familie ${color.name}`;
}
