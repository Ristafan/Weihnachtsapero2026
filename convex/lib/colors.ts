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
  // Not used by default, the admin can pick them (FR-12).
  { key: "weiss", name: "Weiss", hex: "#F4F1EA", fg: DARK },
  { key: "hellblau", name: "Hellblau", hex: "#8CD0F7", fg: DARK },
  { key: "flieder", name: "Flieder", hex: "#CDB2F2", fg: DARK },
  { key: "silber", name: "Silber", hex: "#A9B4BC", fg: DARK },
  { key: "braun", name: "Braun", hex: "#8B5A3C", fg: LIGHT },
];

export const MIN_FAMILIES = 2;
export const MAX_FAMILIES = 6;
export const DEFAULT_FAMILY_COUNT = 4;

// Custom colors (FR-12): the color key is the hex value itself, "#RRGGBB".
const CUSTOM_KEY = /^#[0-9A-F]{6}$/;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Hue 0–360, saturation and lightness 0–1. */
function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const l = max - d / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
}

/** German name of a custom color, or null for red and green (reserved for Päckli). */
function describe(hex: string): string | null {
  const { h, s, l } = hsl(hex);
  if (l > 0.9) return "Weiss";
  if (l < 0.1) return "Schwarz";
  if (s < 0.15) return l > 0.8 ? "Weiss" : l > 0.45 ? "Silber" : "Grau";
  if (h < 15 || h >= 343) return l > 0.8 ? "Rosa" : null;
  if (h < 40) return l < 0.42 ? "Braun" : "Orange";
  if (h < 70) return "Gelb";
  if (h < 165) return null;
  if (h < 195) return "Türkis";
  if (h < 250) return l > 0.68 ? "Hellblau" : l < 0.28 ? "Dunkelblau" : "Blau";
  if (h < 290) return l > 0.75 ? "Flieder" : "Violett";
  return "Pink";
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Checks a palette key or a hex value ("#1fb5b0", "1FB5B0") and returns the key to store. */
export function parseColor(raw: string): { ok: true; key: string } | { ok: false; reason: "invalid_color" | "reserved_color" } {
  const input = raw.trim();
  if (FAMILY_COLORS.some((c) => c.key === input)) return { ok: true, key: input };
  const hex = `#${input.replace(/^#/, "").toUpperCase()}`;
  if (!CUSTOM_KEY.test(hex)) return { ok: false, reason: "invalid_color" };
  const known = FAMILY_COLORS.find((c) => c.hex === hex);
  if (known) return { ok: true, key: known.key };
  return describe(hex) ? { ok: true, key: hex } : { ok: false, reason: "reserved_color" };
}

export function colorByKey(key: string): FamilyColor {
  const color = FAMILY_COLORS.find((c) => c.key === key);
  const customName = !color && CUSTOM_KEY.test(key) ? describe(key) : null;
  if (customName) return { key, name: customName, hex: key, fg: contrast(key, DARK) >= contrast(key, LIGHT) ? DARK : LIGHT };
  if (!color) throw new Error(`Unknown family color: ${key}`);
  return color;
}

/** "Familie Blau", or "Familie Blau 2" if another family already has that name. */
export function defaultFamilyName(color: FamilyColor, taken: readonly string[] = []): string {
  const base = `Familie ${color.name}`;
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

export function isDefaultFamilyName(name: string, color: FamilyColor): boolean {
  const base = `Familie ${color.name}`;
  return name === base || (name.startsWith(`${base} `) && /^\d+$/.test(name.slice(base.length + 1)));
}
