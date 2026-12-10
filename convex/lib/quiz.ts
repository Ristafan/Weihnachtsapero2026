// FR-44a: answers for the final Familienrunde game, a quiz about the game
// itself. Everything is derived from data the game stores anyway:
// encounters (with both families at the time of play) and the feed.
// Counts use played encounters only (COMPLETED, not voided).

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { listFamilies } from "./game";

const MAX_ROWS = 5000;

type FamilyId = Id<"families">;

export type QuizFamily = { familyId: FamilyId; name: string; colorKey: string };

export type QuizAnswer = {
  key: string;
  question: string;
  /** The answer: one family, several on a tie, or a pair. Empty = nobody (e.g. no duels). */
  winners: QuizFamily[][];
  /** Short explanation, e.g. "3 von 4 Duellen gewonnen". */
  detail: string;
  /** True when `detail`/`values` contain points (kept off the TV before FINISHED). */
  aboutPoints: boolean;
  /** Every family's value, for the quiz master. */
  values: { label: string; value: string }[];
  /** Time of the event, if the answer is about one (first feed entry). */
  at?: number;
};

/** FR-44a: the ten questions, in order. Shown before the answers so families can guess. */
export const QUIZ_QUESTIONS = [
  { key: "duel_win_rate", question: "Welche Familie hat die beste Siegquote in Duellen?" },
  { key: "duel_points_lost", question: "Welche Familie hat in Duellen am meisten Punkte verloren?" },
  { key: "duels_started", question: "Welche Familie hat am meisten Duelle gestartet?" },
  { key: "green_collected", question: "Welche Familie hat am meisten grüne Päckli gesammelt?" },
  { key: "green_points", question: "Welche Familie hat mit grünen Päckli am meisten Punkte geholt?" },
  { key: "most_encounters", question: "Welche Familie hatte insgesamt am meisten Begegnungen?" },
  { key: "fewest_encounters", question: "Welche Familie hatte am wenigsten Begegnungen?" },
  { key: "most_challenged", question: "Welche Familie wurde am häufigsten herausgefordert?" },
  { key: "top_pair", question: "Welche zwei Familien haben am häufigsten gegeneinander gespielt?" },
  { key: "first_feed", question: "Welche zwei Familien hatten den allerersten Eintrag im Fernseher-Feed?" },
] as const;

/** FR-44a: the questions are out (TV + phones) once games 1 and 2 of the Familienrunde are entered. */
export function quizOpen(game: Pick<Doc<"game">, "phase" | "familienrundeResults"> | null): boolean {
  if (game?.phase !== "FAMILIENRUNDE") return false;
  const done = new Set((game.familienrundeResults ?? []).map((r) => r.game));
  return done.has(1) && done.has(2);
}

const QUESTION = Object.fromEntries(QUIZ_QUESTIONS.map((q) => [q.key, q.question])) as Record<string, string>;

const pct = (x: number) => `${Math.round(x * 100)} %`;

export async function quizAnswers(ctx: QueryCtx): Promise<QuizAnswer[]> {
  const families = await listFamilies(ctx);
  const fam = new Map<FamilyId, QuizFamily>(families.map((f) => [f._id, { familyId: f._id, name: f.name, colorKey: f.colorKey }]));
  const played = (await ctx.db.query("encounters").take(MAX_ROWS)).filter((e) => e.state === "COMPLETED" && !e.voided);
  const duels = played.filter((e) => e.color === "red");
  const greensWon = played.filter((e) => e.color === "green" && e.result === "success");

  const familyOf = (e: Doc<"encounters">, playerId: Id<"players"> | undefined) =>
    playerId === e.challengerId ? e.challengerFamilyId : e.targetFamilyId;
  const counter = () => new Map<FamilyId, number>(families.map((f) => [f._id, 0]));
  const add = (m: Map<FamilyId, number>, id: FamilyId, by = 1) => m.set(id, (m.get(id) ?? 0) + by);

  /** Families with the highest (or lowest) value; nobody if the best value is 0 and `zeroIsNobody`. */
  function best(values: Map<FamilyId, number>, opts: { lowest?: boolean; zeroIsNobody?: boolean } = {}) {
    const entries = [...values].filter(([id]) => fam.has(id));
    if (entries.length === 0) return { winners: [] as QuizFamily[][], value: 0 };
    const target = opts.lowest ? Math.min(...entries.map(([, v]) => v)) : Math.max(...entries.map(([, v]) => v));
    if (opts.zeroIsNobody && target === 0) return { winners: [], value: 0 };
    return { winners: entries.filter(([, v]) => v === target).map(([id]) => [fam.get(id)!]), value: target };
  }
  const list = (values: Map<FamilyId, number>, format: (v: number) => string) =>
    [...values]
      .filter(([id]) => fam.has(id))
      .sort((a, b) => b[1] - a[1])
      .map(([id, v]) => ({ label: fam.get(id)!.name, value: format(v) }));

  const answers: QuizAnswer[] = [];

  // 1. Best duel win rate (families without duels don't count).
  {
    const playedDuels = counter();
    const won = counter();
    for (const e of duels) {
      add(playedDuels, e.challengerFamilyId);
      add(playedDuels, e.targetFamilyId);
      if (e.winnerId) add(won, familyOf(e, e.winnerId));
    }
    const rate = new Map([...playedDuels].filter(([, n]) => n > 0).map(([id, n]) => [id, (won.get(id) ?? 0) / n]));
    const top = best(rate);
    const one = top.winners[0]?.[0];
    answers.push({
      key: "duel_win_rate",
      question: QUESTION.duel_win_rate,
      winners: top.winners,
      detail: one ? `${won.get(one.familyId)} von ${playedDuels.get(one.familyId)} Duellen gewonnen (${pct(top.value)})` : "Es gab keine Duelle.",
      aboutPoints: false,
      values: [...playedDuels]
        .filter(([id]) => fam.has(id))
        .sort((a, b) => (rate.get(b[0]) ?? -1) - (rate.get(a[0]) ?? -1))
        .map(([id, n]) => ({ label: fam.get(id)!.name, value: n === 0 ? "keine Duelle" : `${won.get(id)}/${n} (${pct(rate.get(id)!)})` })),
    });
  }

  // 2. Most points lost in duels (the loser's family loses the stake).
  {
    const lost = counter();
    for (const e of duels) if (e.loserId) add(lost, familyOf(e, e.loserId), e.value);
    const top = best(lost, { zeroIsNobody: true });
    answers.push({
      key: "duel_points_lost",
      question: QUESTION.duel_points_lost,
      winners: top.winners,
      detail: top.winners.length ? `${top.value} Punkte verloren` : "Niemand hat in Duellen Punkte verloren.",
      aboutPoints: true,
      values: list(lost, (v) => `${v} Punkte`),
    });
  }

  // 3. Most duels started.
  {
    const started = counter();
    for (const e of duels) add(started, e.challengerFamilyId);
    const top = best(started, { zeroIsNobody: true });
    answers.push({
      key: "duels_started",
      question: QUESTION.duels_started,
      winners: top.winners,
      detail: top.winners.length ? `${top.value} Duelle gestartet` : "Es gab keine Duelle.",
      aboutPoints: false,
      values: list(started, (v) => `${v}`),
    });
  }

  // 4 + 5. Green Päckli done (both families collect one) and the points from them.
  {
    const collected = counter();
    const points = counter();
    for (const e of greensWon) {
      for (const id of [e.challengerFamilyId, e.targetFamilyId]) {
        add(collected, id);
        add(points, id, e.value);
      }
    }
    const topCount = best(collected, { zeroIsNobody: true });
    answers.push({
      key: "green_collected",
      question: QUESTION.green_collected,
      winners: topCount.winners,
      detail: topCount.winners.length ? `${topCount.value} grüne Päckli geschafft` : "Noch kein grünes Päckli geschafft.",
      aboutPoints: false,
      values: list(collected, (v) => `${v}`),
    });
    const topPoints = best(points, { zeroIsNobody: true });
    answers.push({
      key: "green_points",
      question: QUESTION.green_points,
      winners: topPoints.winners,
      detail: topPoints.winners.length ? `${topPoints.value} Punkte` : "Noch keine Punkte mit grünen Päckli.",
      aboutPoints: true,
      values: list(points, (v) => `${v} Punkte`),
    });
  }

  // 6 + 7. Encounters overall (each counts for both families).
  {
    const count = counter();
    for (const e of played) {
      add(count, e.challengerFamilyId);
      add(count, e.targetFamilyId);
    }
    const most = best(count, { zeroIsNobody: true });
    answers.push({
      key: "most_encounters",
      question: QUESTION.most_encounters,
      winners: most.winners,
      detail: most.winners.length ? `${most.value} Begegnungen` : "Es gab noch keine Begegnungen.",
      aboutPoints: false,
      values: list(count, (v) => `${v}`),
    });
    const fewest = best(count, { lowest: true });
    answers.push({
      key: "fewest_encounters",
      question: QUESTION.fewest_encounters,
      winners: fewest.winners,
      detail: `${fewest.value} ${fewest.value === 1 ? "Begegnung" : "Begegnungen"}`,
      aboutPoints: false,
      values: list(count, (v) => `${v}`),
    });
  }

  // 8. Challenged most often (target of a played encounter).
  {
    const challenged = counter();
    for (const e of played) add(challenged, e.targetFamilyId);
    const top = best(challenged, { zeroIsNobody: true });
    answers.push({
      key: "most_challenged",
      question: QUESTION.most_challenged,
      winners: top.winners,
      detail: top.winners.length ? `${top.value}-mal herausgefordert` : "Es gab noch keine Begegnungen.",
      aboutPoints: false,
      values: list(challenged, (v) => `${v}`),
    });
  }

  // 9. The pair of families that played each other most often.
  {
    const pairs = new Map<string, { ids: [FamilyId, FamilyId]; n: number }>();
    for (const e of played) {
      const ids = [e.challengerFamilyId, e.targetFamilyId].sort() as [FamilyId, FamilyId];
      const key = ids.join("|");
      pairs.set(key, { ids, n: (pairs.get(key)?.n ?? 0) + 1 });
    }
    const known = [...pairs.values()].filter((p) => fam.has(p.ids[0]) && fam.has(p.ids[1]));
    const max = Math.max(0, ...known.map((p) => p.n));
    const top = max > 0 ? known.filter((p) => p.n === max) : [];
    answers.push({
      key: "top_pair",
      question: QUESTION.top_pair,
      winners: top.map((p) => p.ids.map((id) => fam.get(id)!)),
      detail: top.length ? `${max}-mal gegeneinander` : "Es gab noch keine Begegnungen.",
      aboutPoints: false,
      values: known
        .sort((a, b) => b.n - a.n)
        .map((p) => ({ label: `${fam.get(p.ids[0])!.name} + ${fam.get(p.ids[1])!.name}`, value: `${p.n}` })),
    });
  }

  // 10. The pair behind the very first finished challenge or duel in the TV
  // feed (hidden entries never showed; renames, hat changes etc. don't count).
  {
    const ENCOUNTER_FEED = new Set(["green_success", "green_fail", "red_win"]);
    let first: Doc<"feed"> | null = null;
    for await (const f of ctx.db.query("feed").order("asc")) {
      if (!f.hidden && ENCOUNTER_FEED.has(f.type) && f.familyIds.filter((id) => fam.has(id)).length === 2) {
        first = f;
        break;
      }
    }
    answers.push({
      key: "first_feed",
      question: QUESTION.first_feed,
      winners: first ? [first.familyIds.filter((id) => fam.has(id)).map((id) => fam.get(id)!)] : [],
      detail: first ? `«${first.text}»` : "Noch kein Eintrag.",
      // The text was on the TV feed during the game already.
      aboutPoints: false,
      values: [],
      at: first?._creationTime,
    });
  }

  return answers;
}
