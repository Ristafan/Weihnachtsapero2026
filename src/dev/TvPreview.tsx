// DEV ONLY: the TV with sample data. /__preview/tv?s=board|lobby|countdown|finale&step=n
// On the board, the ranking reshuffles every few seconds to show the FLIP animation.

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { TvView, type TvState } from "../tv/TvScreen";

const id = (s: string) => s as never;
const now = Date.now();
const min = 60_000;

const families = [
  { familyId: id("f-blau"), name: "Die Elche", colorKey: "blau", memberIds: ["a", "b", "c", "d", "e", "f"].map((x) => id(`blau-${x}`)) },
  { familyId: id("f-gelb"), name: "Familie Gelb", colorKey: "gelb", memberIds: ["a", "b", "c", "d", "e"].map((x) => id(`gelb-${x}`)) },
  { familyId: id("f-pink"), name: "Die Rentiere", colorKey: "pink", memberIds: ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((x) => id(`pink-${x}`)) },
  { familyId: id("f-orange"), name: "Familie Orange", colorKey: "orange", memberIds: ["a", "b", "c", "d"].map((x) => id(`orange-${x}`)) },
];

const players = [
  { playerId: id("pink-a"), name: "Corinne", colorKey: "pink" },
  { playerId: id("blau-b"), name: "Hansruedi", colorKey: "blau" },
  { playerId: id("gelb-c"), name: "Mirjam", colorKey: "gelb" },
  { playerId: id("orange-a"), name: "Sämi", colorKey: "orange" },
  { playerId: id("blau-d"), name: "Elsbeth", colorKey: "blau" },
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
    hat: { playerId: top[0].playerId, name: top[0].name, colorKey: top[0].colorKey, changedAt: null },
    familyRanking: fam.map((f, i) => ({ ...f, place: i === 2 ? 2 : i + 1 })),
    topPlayers: top.map((p, i) => ({ ...p, place: i + 1, hasHat: i === 0 })),
    feed,
    lobbyFamilies: null,
    finale: null,
  };
  if (screen === "lobby") {
    return {
      ...base,
      phase: "LOBBY",
      lobbyFamilies: families.map((f, fi) => ({
        familyId: f.familyId,
        name: f.name,
        colorKey: f.colorKey,
        members: f.memberIds.slice(0, 2 + fi).map((m, i) => ({ playerId: m, name: ["Anna", "Beat", "Ruth", "Ueli", "Vreni", "Gabi"][i] })),
      })),
    } as TvState;
  }
  if (screen === "finale") {
    return {
      ...base,
      phase: "FINISHED",
      finale: {
        step,
        familiesLastToFirst: [...families].reverse().map((f, i) => ({ ...f, place: 4 - i, points: [4, 19, 31, 46][i] })),
        winners: [{ playerId: players[0].playerId, name: "Corinne", points: 23, colorKey: "pink" }],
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

  return <TvView state={makeState(screen, shift, step)} now={clock} />;
}
