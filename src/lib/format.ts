import { colorByKey, type FamilyColor } from "../../convex/lib/colors";

export type AgeGroup = "u30" | "30-49" | "50plus";

export const AGE_GROUPS: { value: AgeGroup; label: string }[] = [
  { value: "u30", label: "unter 30" },
  { value: "30-49", label: "30–49" },
  { value: "50plus", label: "50+" },
];

/**
 * The default family name already starts with "Familie" (FR-13), so FR-9's
 * "Du bist in Familie {Name}" would read "Familie Familie Blau". Only prefix
 * names that don't start with it (e.g. after a rename to "Die Elche").
 */
export function familyLabel(name: string): string {
  return /^familie\s/i.test(name) ? name : `Familie ${name}`;
}

export function familyColor(colorKey: string): FamilyColor {
  return colorByKey(colorKey);
}

/** Card link encoded in the QR code: `<base>/k/<token>` (FR-1). */
export function cardUrl(baseUrl: string | null | undefined, token: string): string {
  const base = (baseUrl || window.location.origin).replace(/\/+$/, "");
  return `${base}/k/${token}`;
}

const REASONS: Record<string, string> = {
  name_taken: "Den Namen gibt es schon. Nimm einen Spitznamen.",
  invalid_name: "Bitte gib einen Vornamen mit 1 bis 20 Zeichen ein.",
  card_claimed: "Diese Karte ist schon vergeben.",
  card_unknown: "Diese Karte kennen wir nicht.",
  foreign_card: "Diese Karte gehört jemand anderem.",
  registration_closed: "Das Spiel ist vorbei. Anmelden geht nicht mehr.",
  wrong_password: "Falsches Passwort.",
  not_configured: "ADMIN_PASSWORD ist in Convex nicht gesetzt.",
  invalid_count: "Bitte eine Zahl von 1 bis 200 eingeben.",
  too_many_cards: "Es gibt schon zu viele Karten.",
  unknown_family: "Diese Familie gibt es nicht.",
};

export function reasonText(reason: string): string {
  return REASONS[reason] ?? "Etwas ist schiefgelaufen. Bitte nochmals versuchen.";
}
