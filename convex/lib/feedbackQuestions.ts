// FR-61 feedback questions. Shared by the backend (validation) and the
// frontend (page + admin tab). Keys are stored in the database: never rename
// a key, only its text.

/** Answer scale, best first. Stored value: 5 = "trifft zu" … 1 = "trifft nicht zu". */
export const SCALE = [
  { value: 5, label: "trifft zu" },
  { value: 4, label: "trifft eher zu" },
  { value: 3, label: "teils-teils" },
  { value: 2, label: "trifft eher nicht zu" },
  { value: 1, label: "trifft nicht zu" },
] as const;

export const SCALE_QUESTIONS = [
  { key: "enriched", text: "Das Spiel hat den Abend für mich bereichert." },
  { key: "newPeople", text: "Ich bin mit Leuten ins Gespräch gekommen, mit denen ich sonst wenig zu tun gehabt hätte." },
  { key: "generations", text: "Es hat gut funktioniert, dass in jeder Familie mehrere Generationen zusammen gespielt haben." },
  { key: "rulesClear", text: "Nach der Einführung waren mir die Spielregeln klar." },
  { key: "appEasy", text: "Die App war einfach zu bedienen." },
  { key: "paeckliMix", text: "Die Päckli waren abwechslungsreich und nicht zu leicht oder zu schwer." },
  { key: "noPressure", text: "Ich konnte selbst entscheiden, wie viel ich mitspiele, und habe mich nie gedrängt gefühlt." },
  { key: "enoughTime", text: "Neben dem Spiel blieb genug Zeit zum Essen, Trinken und Plaudern." },
  { key: "familyRound", text: "Die Familienrunde war ein guter Abschluss des Abends." },
  { key: "again", text: "Nächstes Jahr würde ich gern wieder mitspielen." },
] as const;

export const OPEN_QUESTIONS = [
  { key: "paeckli", text: "Welches Päckli hat dir am besten gefallen? Gab es eines, das gar nicht gepasst hat?" },
  { key: "annoying", text: "Hat dich etwas gestört oder genervt?" },
  { key: "keep", text: "Was würdest du unbedingt beibehalten?" },
  { key: "change", text: "Was würdest du ändern oder weglassen?" },
  { key: "other", text: "Möchtest du uns sonst noch etwas sagen?" },
] as const;

export const FEEDBACK_NAME_MAX = 60;
export const FEEDBACK_ANSWER_MAX = 2000;
