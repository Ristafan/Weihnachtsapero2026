import { colorByKey, type FamilyColor } from "../../convex/lib/colors";

export type AgeGroup = "u30" | "30-49" | "50plus";

export const AGE_GROUPS: { value: AgeGroup; label: string }[] = [
  { value: "u30", label: "unter 30" },
  { value: "30-49", label: "30–49" },
  { value: "50plus", label: "50+" },
];

/** Family name for display: shown exactly as chosen ("Familie Blau", "Die Elche"). */
export function familyLabel(name: string): string {
  return name.trim();
}

/**
 * Family name inside a sentence (FR-9 "Du bist in Familie {Name}"): the default
 * names already start with "Familie"; a renamed family reads "der Familie «Die Elche»".
 */
export function familyPhrase(name: string): string {
  const n = name.trim();
  return /^familie\s/i.test(n) ? n : `der Familie «${n}»`;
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
  privacy_required: "Bitte bestätige zuerst den Datenschutzhinweis.",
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
  not_running: "Gerade können keine neuen Herausforderungen starten.",
  self_inactive: "Du bist gerade nicht dabei.",
  self_busy: "Du spielst gerade schon.",
  target_unknown: "Diese Person gibt es nicht mehr.",
  target_inactive: "Diese Person ist nicht mehr dabei.",
  target_busy: "Diese Person spielt gerade.",
  same_family: "Das ist deine eigene Familie.",
  round_rule: "Fordere zuerst die anderen in dieser Familie heraus.",
  generation_rule: "Fordere jetzt jemanden aus einer anderen Generation heraus.",
  no_paeckli: "Es gibt gerade keine Päckli.",
  duel_not_allowed: "Duell nicht mehr möglich – wähle ein anderes Päckli.",
  paeckli_unavailable: "Dieses Päckli ist nicht mehr verfügbar.",
  paeckli_gone: "Dieses Päckli gibt es nicht mehr.",
  paeckli_in_play: "Dieses Päckli wird gerade gespielt. Versuche es nachher nochmals.",
  paeckli_busy: "Dieses Päckli ist gerade besetzt – wähle ein anderes.",
  offer_unknown: "Diese Auswahl ist nicht mehr gültig.",
  already_done: "Das ist schon erledigt.",
  game_finished: "Das Spiel ist vorbei.",
  not_yours: "Das ist nicht deine Herausforderung.",
  not_found: "Diese Herausforderung gibt es nicht mehr.",
  already_sent_back: "Ihr habt schon ein anderes Päckli genommen.",
  no_replacement: "Es gibt kein anderes passendes Päckli.",
  answer_required: "Tragt zuerst eure Antwort ein.",
  wrong_color: "Das passt nicht zu diesem Päckli.",
  wrong_phase: "Das geht in dieser Phase nicht.",
  invalid_email: "Diese E-Mail-Adresse stimmt nicht. Bitte prüfe sie.",
  invalid_feedback: "Das Feedback konnte nicht gespeichert werden. Bitte lade die Seite neu.",
  feedback_empty: "Beantworte mindestens eine Frage – egal welche.",
  feedback_too_long: "Eine Antwort ist zu lang. Bitte kürze sie etwas.",
  feedback_full: "Es kann leider kein Feedback mehr gespeichert werden.",
  invalid_url: "Bitte einen Link eingeben, der mit https:// beginnt.",
  invalid_batch: "Diesen Stapel kann man nicht löschen.",
  invalid_family_count: "Es können 2 bis 6 Familien sein.",
  families_fixed: "Das Spiel läuft schon. Die Anzahl Familien ist jetzt fix.",
  family_not_empty: "In der letzten Familie sind noch Leute. Verschiebe sie zuerst im Tab «Spieler».",
  invalid_color: "Bitte einen Hex-Wert mit 6 Zeichen eingeben, zum Beispiel #1FB5B0.",
  reserved_color: "Rot und Grün sind für die Päckli reserviert. Bitte nimm eine andere Farbe.",
  invalid_family_name: "Der Name braucht 1 bis 24 Zeichen.",
  invalid_minutes: "Bitte 1 bis 120 Minuten eingeben.",
  invalid_results: "Bitte für jede Familie Platz und Punkte eintragen.",
  games_missing: "Trage zuerst Spiel 1 und Spiel 2 ein.",
};

export type PaeckliColor = "green" | "red";

/** "Challenge" (green) or "Duell" (red), spec §3. */
export const paeckliKind = (color: PaeckliColor) => (color === "red" ? "Duell" : "Challenge");

/** Green: points for both; red: stake. */
export const valueText = (color: PaeckliColor, value: number) =>
  color === "red" ? `Einsatz ${value}` : `${value} ${value === 1 ? "Punkt" : "Punkte"}`;

export function reasonText(reason: string): string {
  return REASONS[reason] ?? "Etwas ist schiefgelaufen. Bitte nochmals versuchen.";
}
