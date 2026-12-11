// DEV ONLY: renders screens with sample data for visual checks (headless
// screenshots), without a Convex backend. Route /__preview?s=<screen>.
// Not included in production builds (see router.tsx).

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { AnalyticsView, type AnalyticsData } from "../admin/AnalyticsPanel";
import { Confirmation } from "../entry/Confirmation";
import { CutoutPreview } from "./CutoutPreview";
import { FinalScreen, type Wrapped } from "../player/final/FinalScreen";
import { drawCollage } from "../player/final/collage";
import { SAMPLE_PHOTO } from "./samplePhoto";
import { ChallengeView, type ChallengeList } from "../player/ChallengeTab";
import type { FeedItem } from "../player/FamilyChat";
import { FamilyTab } from "../player/FamilyTab";
import { ActiveEncounter } from "../player/overlays/ActiveEncounter";
import { IncomingRequest } from "../player/overlays/IncomingRequest";
import { NewLeader } from "../player/overlays/NewLeader";
import { PhotoSheet } from "../player/PhotoSheet";
import { PlayerShell, type Me, type Mine, type Tab } from "../player/PlayerApp";

// Sample ids: plain strings standing in for Convex ids.
const id = (s: string) => s as never;
const AGES = ["u30", "30-49", "50plus"] as const;
const ageOf = (i: number) => AGES[i % AGES.length];


const now = Date.now();
const min = 60_000;

const names = ["Anna", "Beat", "Corinne", "Dänu", "Elsbeth", "Fritz", "Gabi", "Hansruedi", "Ines"];

const sampleMe: Me = {
  playerId: id("p-anna"),
  name: "Anna",
  photoUrl: SAMPLE_PHOTO,
  ageGroup: "30-49",
  status: "active",
  isLeader: true,
  leaderSince: now - 2 * min,
  points: 7,
  phase: "RUNNING",
  family: { name: "Die Elche", colorKey: "blau", points: 18 },
  members: names.slice(0, 7).map((n, i) => ({
    playerId: id(`p-${n.toLowerCase()}`),
    name: n,
    gone: i === 5,
    isMe: i === 0,
    hasHat: i === 2,
    photoUrl: i === 0 || i === 3 ? SAMPLE_PHOTO : null,
    ageGroup: ageOf(i + 1),
  })),
};

const sampleFeed: FeedItem[] = [
    { feedId: id("f1"), type: "game_started", text: "Das Spiel hat begonnen. Viel Spass!", createdAt: now - 52 * min, actor: null },
    {
      feedId: id("f2"),
      type: "family_renamed",
      text: "Familie Blau heisst jetzt «Die Elche».",
      createdAt: now - 48 * min,
      actor: { playerId: id("p-beat"), name: "Beat", colorKey: "blau", isMe: false, photoUrl: null, ageGroup: "50plus" },
    },
    {
      feedId: id("f3"),
      type: "green_success",
      text: "Anna (Die Elche) und Mirjam (Familie Gelb) sind sich einig: «Last Christmas» ist der schlimmste Weihnachtssong aller Zeiten. +3 für beide.",
      createdAt: now - 31 * min,
      actor: { playerId: id("p-anna"), name: "Anna", colorKey: "blau", isMe: true, photoUrl: SAMPLE_PHOTO, ageGroup: "30-49" },
    },
    {
      feedId: id("f4"),
      type: "red_win",
      text: "Corinne (Die Elche) besiegt Thomas im Duell und klaut Familie Pink 2 Punkte.",
      createdAt: now - 17 * min,
      actor: { playerId: id("p-thomas"), name: "Thomas", colorKey: "pink", isMe: false, photoUrl: null, ageGroup: "50plus" },
    },
    {
      feedId: id("f5"),
      type: "hat_changed",
      text: "Die Weihnachtsmütze wandert zu Corinne.",
      createdAt: now - 17 * min,
      actor: null,
    },
    {
      feedId: id("f6"),
      type: "green_fail",
      text: "Dänu und Lukas sind an «Rentier-Balance» gescheitert.",
      createdAt: now - 4 * min,
      actor: { playerId: id("p-dänu"), name: "Dänu", colorKey: "blau", isMe: false, photoUrl: null, ageGroup: "50plus" },
    },
];

const sampleList: ChallengeList = {
  phase: "RUNNING",
  canChallenge: true,
  generationHint: { lastOpponentName: "Mirjam" },
  families: [
    {
      familyId: id("fam-gelb"),
      name: "Familie Gelb",
      colorKey: "gelb",
      round: 2,
      members: ["Mirjam", "Lukas", "Ruth", "Sämi", "Vreni"].map((n, i) => ({
        playerId: id(`g-${n}`),
        name: n,
        photoUrl: i === 1 ? SAMPLE_PHOTO : null,
        ageGroup: ageOf(i),
        state: (["available", "generation", "grey", "busy", "available"] as const)[i],
      })),
    },
    {
      familyId: id("fam-pink"),
      name: "Die Rentiere",
      colorKey: "pink",
      round: 1,
      members: ["Thomas", "Ueli", "Yvonne"].map((n, i) => ({ playerId: id(`k-${n}`), name: n, photoUrl: null, ageGroup: ageOf(i), state: "available" as const })),
    },
    { familyId: id("fam-orange"), name: "Familie Orange", colorKey: "orange", round: 1, members: [] },
  ],
};

const pending: Extract<NonNullable<Mine["open"]>, { state: "PENDING" }> = {
  encounterId: id("e1"),
  state: "PENDING",
  role: "target",
  other: { playerId: id("g-Mirjam"), name: "Mirjam", familyName: "Familie Gelb", colorKey: "gelb", photoUrl: SAMPLE_PHOTO, ageGroup: "u30" },
  paeckli: { color: "red", topic: "Sprache", value: 2, location: null, material: null },
  expiresAt: now + 84_000,
};

const active: Extract<NonNullable<Mine["open"]>, { state: "ACTIVE" }> = {
  encounterId: id("e2"),
  state: "ACTIVE",
  role: "challenger",
  other: { playerId: id("k-Thomas"), name: "Thomas", familyName: "Die Rentiere", colorKey: "pink", photoUrl: null, ageGroup: "50plus" },
  paeckli: {
    color: "green",
    topic: "Debatte",
    value: 3,
    location: "Klavier",
    material: null,
    goal: "Geschafft, wenn ihr euch einig seid.",
    title: "Der schlimmste Weihnachtssong",
    instructions: "Einigt euch auf den schlimmsten Weihnachtssong aller Zeiten. Ihr müsst beide wirklich dahinterstehen.",
    requiresAnswer: true,
    answerPrompt: "Welcher Song?",
    photoUrl: null,
  },
  sentBack: false,
  iVotedAbort: false,
  otherVotedAbort: false,
};

/**
 * A 390 px "phone": the transform makes it the containing block for fixed
 * elements (tab bar, overlays), so they stay inside the frame.
 */
function Phone({ children, height }: { children: React.ReactNode; height: number }) {
  return (
    <div className="bg-app relative overflow-hidden" style={{ width: 390, height, transform: "translateZ(0)" }}>
      {children}
    </div>
  );
}

export function sampleAnalytics(): AnalyticsData {
  const start = now - 4 * 60 * min;
  const fams = [
    { familyId: id("fa"), name: "Die Elche", colorKey: "blau" },
    { familyId: id("fb"), name: "Familie Gelb", colorKey: "gelb" },
    { familyId: id("fc"), name: "Die Rentiere", colorKey: "pink" },
    { familyId: id("fd"), name: "Familie Orange", colorKey: "orange" },
  ];
  // Deterministic pseudo-random events
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const familyEvents: AnalyticsData["familyEvents"] = [];
  for (let i = 0; i < 70; i++) {
    const f = fams[Math.floor(rnd() * 4)];
    const t = start + 10 * min + (i / 70) * (3.4 * 60 * min);
    const duel = rnd() < 0.2;
    familyEvents.push({ t, familyId: f.familyId, delta: duel ? (rnd() < 0.5 ? 2 : -2) : 1 + Math.floor(rnd() * 3), reason: "encounter" });
  }
  [30, 20, 10, 0].forEach((p, i) => p && familyEvents.push({ t: start + 3.8 * 60 * min, familyId: fams[i].familyId, delta: p, reason: "familienrunde" }));
  const points = new Map<string, number>();
  for (const e of familyEvents) points.set(e.familyId, (points.get(e.familyId) ?? 0) + e.delta);
  return {
    startAt: start,
    families: fams.map((f) => ({ ...f, points: points.get(f.familyId) ?? 0 })),
    familyEvents,
    counts: { completed: 58, greenSuccess: 39, greenFail: 8, duels: 11, declinedOrExpired: 6, players: 27 },
    mostActive: [
      { name: "Corinne", count: 9 },
      { name: "Hansruedi", count: 8 },
      { name: "Mirjam", count: 7 },
    ],
    favourites: [
      { title: "Der schlimmste Weihnachtssong", color: "green", count: 6 },
      { title: "Zungenbrecher", color: "red", count: 4 },
    ],
  };
}

export function Preview() {
  const [params] = useSearchParams();
  const screen = params.get("s") ?? "family";
  const height = Number(params.get("h") ?? 844);
  const [tab, setTab] = useState<Tab>(screen === "challenge" ? "challenge" : "family");

  if (screen === "cutout") return <CutoutPreview src={params.get("img") ?? "/__testface.jpg"} />;
  if (screen === "collage") return <CollagePreview />;
  // /__preview?s=final (photo question) · ?s=final&answered=1 (Rückblick)
  if (screen === "final") {
    const wrapped: Wrapped = {
      name: "Anna",
      ageGroup: "30-49",
      stats: {
        points: 14,
        place: 3,
        playerCount: 24,
        family: { name: "Die Elche", colorKey: "blau", place: 2, familyCount: 4 },
        played: 7,
        started: 4,
        challenged: 3,
        greenDone: 4,
        greenFailed: 1,
        duelsWon: 1,
        duelsLost: 1,
        opponents: 6,
        familiesMet: 3,
        topOpponent: { name: "Mirjam", count: 2 },
        topTopic: { topic: "Debatte", count: 3 },
        answers: ["Last Christmas"],
      },
      photos: {
        shareUrl: "https://www.dropbox.com/request/beispiel",
        answer: params.get("answered") ? { email: "anna@example.ch", uploadOpened: true, declined: false } : null,
      },
    };
    return <FinalScreen sessionToken="preview" playerId="p-anna" photoUrl={params.get("photo") ? SAMPLE_PHOTO : null} wrapped={wrapped} onBack={() => {}} />;
  }

  if (screen === "analytics") {
    return (
      <div className="min-h-dvh bg-pine-deep p-4">
        <div className="mx-auto max-w-4xl">
          <AnalyticsView data={sampleAnalytics()} live={false} now={now} />
        </div>
      </div>
    );
  }

  if (screen === "confirm") {
    return (
      <Phone height={height}>
        <main className="flex h-full flex-col px-4 py-5">
          <Confirmation registered={{ playerId: "p-anna", playerName: "Anna", family: { name: "Familie Blau", colorKey: "blau" } }} />
        </main>
      </Phone>
    );
  }

  return (
    <Phone height={height}>
      <PlayerShell me={sampleMe} tab={tab} onTab={setTab}>
        {tab === "family" ? (
          <FamilyTab sessionToken="preview" me={sampleMe} previewFeed={sampleFeed} />
        ) : (
          <ChallengeView list={sampleList} onChallenge={() => undefined} />
        )}
        {screen === "incoming" && <IncomingRequest sessionToken="preview" encounter={pending} />}
        {screen === "active" && <ActiveEncounter sessionToken="preview" encounter={active} />}
        {screen === "leader" && <NewLeader me={sampleMe} />}
        {screen === "photo" && (
          <PhotoSheet sessionToken="preview" playerId="p-anna" photoUrl={SAMPLE_PHOTO} sweater="#2F6FDB" onClose={() => undefined} />
        )}
      </PlayerShell>
    </Phone>
  );
}

/** /__preview?s=collage: the share image alone, at a readable size. */
function CollagePreview() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    void drawCollage({
      name: "Hansruedi",
      familyName: "Die Elche",
      familyHex: "#2F6FDB",
      title: "Kontaktwunder",
      subtitle: "Mit allen anderen Familien gespielt.",
      tiles: [
        { value: "14", label: "Punkte" },
        { value: "3. Platz", label: "von 24" },
        { value: "7", label: "Begegnungen" },
        { value: "4", label: "Challenges geschafft" },
        { value: "1:1", label: "Duelle gewonnen : verloren" },
        { value: "3", label: "Familien getroffen" },
      ],
      lines: ["Am meisten gespielt mit Mirjam (2-mal)", "Lieblingsthema: Debatte"],
      avatar: null,
      avatarFallback: null,
    }).then((b) => setUrl(URL.createObjectURL(b)));
  }, []);
  return url ? <img src={url} alt="" style={{ width: 540 }} /> : null;
}
