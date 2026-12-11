// DEV ONLY: the TV with sample data. /__preview/tv?s=board|lobby|countdown|finale&step=n&families=4..6
// (finale steps with 4 families: 0 intro, 1–3 families, 4–6 podium, 7 Danke, 8 analytics)
// On the board, the ranking reshuffles every few seconds to show the FLIP animation.

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { finaleStages } from "../../convex/lib/finale";
import { TvView, type TvState } from "../tv/TvScreen";
import { sampleAnalytics } from "./Preview";
import { SAMPLE_PHOTO } from "./samplePhoto";

const id = (s: string) => s as never;
const AGES = ["u30", "30-49", "50plus"] as const;
const ageOf = (i: number) => AGES[i % AGES.length];
const now = Date.now();
const min = 60_000;

const allFamilies = [
  { familyId: id("f-blau"), name: "Die Elche", colorKey: "blau", members: ["a", "b", "c", "d", "e", "f"].map((x, i) => ({ playerId: id(`blau-${x}`), photoUrl: i === 1 ? SAMPLE_PHOTO : null, ageGroup: ageOf(i) })) },
  { familyId: id("f-gelb"), name: "Familie Gelb", colorKey: "gelb", members: ["a", "b", "c", "d", "e"].map((x, i) => ({ playerId: id(`gelb-${x}`), photoUrl: null, ageGroup: ageOf(i) })) },
  { familyId: id("f-pink"), name: "Die Rentiere", colorKey: "pink", members: ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((x, i) => ({ playerId: id(`pink-${x}`), photoUrl: i === 0 ? SAMPLE_PHOTO : null, ageGroup: ageOf(i) })) },
  { familyId: id("f-orange"), name: "Familie Orange", colorKey: "orange", members: ["a", "b", "c", "d"].map((x, i) => ({ playerId: id(`orange-${x}`), photoUrl: null, ageGroup: ageOf(i) })) },
  { familyId: id("f-weiss"), name: "Familie Weiss", colorKey: "weiss", members: ["a", "b", "c", "d", "e"].map((x, i) => ({ playerId: id(`weiss-${x}`), photoUrl: null, ageGroup: ageOf(i) })) },
  { familyId: id("f-violett"), name: "Familie Violett", colorKey: "violett", members: ["a", "b", "c", "d", "e"].map((x, i) => ({ playerId: id(`violett-${x}`), photoUrl: null, ageGroup: ageOf(i) })) },
];
const families = allFamilies.slice(0, Number(new URLSearchParams(window.location.search).get("families") ?? 4));

const players = [
  { playerId: id("pink-a"), name: "Corinne", colorKey: "pink", photoUrl: SAMPLE_PHOTO, ageGroup: ageOf(0) },
  { playerId: id("blau-b"), name: "Hansruedi", colorKey: "blau", photoUrl: SAMPLE_PHOTO, ageGroup: ageOf(1) },
  { playerId: id("gelb-c"), name: "Mirjam", colorKey: "gelb", photoUrl: null, ageGroup: ageOf(2) },
  { playerId: id("orange-a"), name: "Sämi", colorKey: "orange", photoUrl: null, ageGroup: ageOf(3) },
  { playerId: id("blau-d"), name: "Elsbeth", colorKey: "blau", photoUrl: null, ageGroup: ageOf(4) },
];

const feed = [
  "Corinne (Die Rentiere) besiegt Thomas im Duell und klaut Familie Gelb 2 Punkte.",
  "Die Weihnachtsmütze wandert zu Corinne.",
  "Anna (Die Elche) und Mirjam (Familie Gelb) sind sich einig: «Last Christmas» ist der schlimmste Weihnachtssong aller Zeiten. +3 für beide.",
  "Familie Blau heisst jetzt «Die Elche».",
  "Dänu und Lukas sind an «Rentier-Balance» gescheitert.",
].map((text, i) => ({ feedId: id(`feed-${i}`), text, createdAt: now - i * 4 * min }));

const rotate = <T,>(list: T[], by: number) => list.map((_, i) => list[(i + by) % list.length]);

function makeState(screen: string, shift: number, step: number): TvState {
  const fam = rotate(families, shift);
  const top = rotate(players, shift);
  const base = {
    countdownEndsAt: screen === "countdown" ? now + 7 * min + 12_000 : null,
    hat: { playerId: top[0].playerId, name: top[0].name, colorKey: top[0].colorKey, photoUrl: top[0].photoUrl, ageGroup: top[0].ageGroup, changedAt: null },
    familyRanking: fam.map((f, i) => ({ ...f, place: i === 2 ? 2 : i + 1 })),
    topPlayers: top.map((p, i) => ({ ...p, place: i + 1, hasHat: i === 0 })),
    feed,
    lobbyFamilies: null,
    finale: null,
    quiz: null,
    quizQuestions: null,
  };
  if (screen === "lobby") {
    return {
      ...base,
      phase: "LOBBY",
      lobbyFamilies: families.map((f, fi) => ({
        familyId: f.familyId,
        name: f.name,
        colorKey: f.colorKey,
        members: f.members.slice(0, families.length > 4 ? 6 : 2 + fi).map((m, i) => ({ ...m, name: ["Anna", "Beat", "Ruth", "Ueli", "Vreni", "Gabi"][i] })),
      })),
    } as TvState;
  }
  if (screen === "finale") {
    const podium = players.slice(0, 3).map((p, i) => ({ ...p, place: i + 1, points: [23, 19, 15][i] }));
    const stages = finaleStages(families.length, podium.map((p) => p.place));
    const at = Math.min(step, stages.length - 1);
    return {
      ...base,
      phase: "FINISHED",
      finale: {
        step: at,
        lastStep: stages.length - 1,
        stage: stages[at],
        familiesLastToFirst: [...families].reverse().map((f, i) => ({ ...f, place: families.length - i, points: [4, 19, 31, 46, 52, 60][i] })),
        podium,
      },
    } as TvState;
  }
  if (screen === "questions") {
    return {
      ...base,
      phase: "FAMILIENRUNDE",
      quizQuestions: [
        "Welche Familie hat die beste Siegquote in Duellen?",
        "Welche Familie hat in Duellen am meisten Punkte verloren?",
        "Welche Familie hat am meisten Duelle gestartet?",
        "Welche Familie hat am meisten grüne Päckli gesammelt?",
        "Welche Familie hat mit grünen Päckli am meisten Punkte geholt?",
        "Welche Familie hatte insgesamt am meisten Begegnungen?",
        "Welche Familie hatte am wenigsten Begegnungen?",
        "Welche Familie wurde am häufigsten herausgefordert?",
        "Welche zwei Familien haben am häufigsten gegeneinander gespielt?",
        "Welche zwei Familien hatten den allerersten Eintrag im Fernseher-Feed?",
      ],
    } as TvState;
  }
  if (screen === "quiz") {
    return {
      ...base,
      phase: "FAMILIENRUNDE",
      quiz: {
        step,
        total: 10,
        question: step === 9 ? "Welche zwei Familien haben am häufigsten gegeneinander gespielt?" : "Welche Familie hat die beste Siegquote in Duellen?",
        winners: step === 9 ? [[families[0], families[2]].map((f) => ({ familyId: f.familyId, name: f.name, colorKey: f.colorKey }))] : [[{ familyId: families[1].familyId, name: families[1].name, colorKey: families[1].colorKey }]],
        detail: step === 9 ? "7-mal gegeneinander" : "3 von 4 Duellen gewonnen (75 %)",
        at: null,
      },
    } as TvState;
  }
  return { ...base, phase: screen === "countdown" ? "COUNTDOWN" : "RUNNING" } as TvState;
}

export function TvPreview() {
  const [params] = useSearchParams();
  const screen = params.get("s") ?? "board";
  const step = Number(params.get("step") ?? 1);
  const animate = params.get("animate") !== "0";
  const [shift, setShift] = useState(0);
  const [clock, setClock] = useState(now);

  useEffect(() => {
    if (!animate) return;
    const id = setInterval(() => setShift((s) => (s + 1) % 4), 2500);
    const tick = setInterval(() => setClock(Date.now()), 500);
    return () => {
      clearInterval(id);
      clearInterval(tick);
    };
  }, [animate]);

  return <TvView state={makeState(screen, shift, step)} now={clock} analytics={sampleAnalytics()} />;
}
