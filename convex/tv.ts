import { query } from "./_generated/server";
import { finaleStages, podium } from "./lib/finale";
import { getGame, listFamilies } from "./lib/game";
import { photoUrlOf } from "./lib/photos";
import { QUIZ_QUESTIONS, quizAnswers, quizOpen } from "./lib/quiz";
import { rank } from "./lib/ranking";

const FEED_LINES = 5;
const TOP_N = 5;

/**
 * Everything the TV shows (FR-37). Public, so POINTS ARE OMITTED before the
 * phase is FINISHED (FR-37, acceptance 17): rankings carry place and name only.
 */
export const state = query({
  args: {},
  handler: async (ctx) => {
    const game = await getGame(ctx);
    const phase = game?.phase ?? "LOBBY";
    const showPoints = phase === "FINISHED";

    const families = await listFamilies(ctx);
    const colorOf = new Map(families.map((f) => [f._id, f.colorKey]));
    const active = await ctx.db
      .query("players")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(1000);
    // Profile photos (FR-57) of everyone shown on the TV; null = animal.
    const photo = new Map(await Promise.all(active.map(async (p) => [p._id, await photoUrlOf(ctx, p)] as const)));
    const familyRanking = rank(families).map((f) => ({
      familyId: f._id,
      place: f.place,
      name: f.name,
      colorKey: f.colorKey,
      // For the small member avatars on the TV (no points).
      members: active.filter((p) => p.familyId === f._id).map((p) => ({ playerId: p._id, photoUrl: photo.get(p._id) ?? null, ageGroup: p.ageGroup })),
      ...(showPoints ? { points: f.points } : {}),
    }));
    const ranked = rank(active);
    const topPlayers = ranked.slice(0, TOP_N).map((p) => ({
      playerId: p._id,
      place: p.place,
      name: p.name,
      colorKey: colorOf.get(p.familyId) ?? "blau",
      hasHat: p._id === game?.hatHolderId,
      photoUrl: photo.get(p._id) ?? null,
      ageGroup: p.ageGroup,
      ...(showPoints ? { points: p.points } : {}),
    }));

    // Newest first; hidden events are skipped (FR-41).
    const feed = [];
    for await (const event of ctx.db.query("feed").order("desc")) {
      if (!event.hidden) feed.push({ feedId: event._id, text: event.text, createdAt: event._creationTime });
      if (feed.length >= FEED_LINES) break;
    }

    const holder = game?.hatHolderId ? active.find((p) => p._id === game.hatHolderId) : undefined;

    // Finale reveal (FR-45), see lib/finale.ts for the sequence.
    let finale = null;
    if (showPoints) {
      const top = podium(active);
      const stages = finaleStages(familyRanking.length, top.map((p) => p.place));
      const step = Math.min(game?.finaleStep ?? 0, stages.length - 1);
      finale = {
        step,
        lastStep: stages.length - 1,
        stage: stages[step],
        familiesLastToFirst: [...familyRanking].reverse(),
        podium: top.map((p) => ({
          playerId: p._id,
          name: p.name,
          place: p.place,
          points: p.points,
          colorKey: colorOf.get(p.familyId) ?? "blau",
          photoUrl: photo.get(p._id) ?? null,
          ageGroup: p.ageGroup,
        })),
      };
    }

    // LOBBY: "who's here" family photos (names only, no points).
    const lobbyFamilies =
      phase === "LOBBY"
        ? families.map((f) => ({
            familyId: f._id,
            name: f.name,
            colorKey: f.colorKey,
            members: active
              .filter((p) => p.familyId === f._id)
              .sort((a, b) => a._creationTime - b._creationTime)
              .map((p) => ({ playerId: p._id, name: p.name, photoUrl: photo.get(p._id) ?? null, ageGroup: p.ageGroup })),
          }))
        : null;

    // FR-44a: the quiz answer the admin is showing. Point values stay off the
    // TV before FINISHED, so point-based details are left out.
    let quiz = null;
    if (phase === "FAMILIENRUNDE" && (game?.quizStep ?? 0) > 0) {
      const all = await quizAnswers(ctx);
      const step = Math.min(game!.quizStep!, all.length);
      const a = all[step - 1];
      quiz = { step, total: all.length, question: a.question, winners: a.winners, detail: a.aboutPoints ? null : a.detail, at: a.at ?? null };
    }

    // FR-44a: after games 1 and 2, the questions (no answers) so families can guess.
    const quizQuestions = quizOpen(game) && !quiz ? QUIZ_QUESTIONS.map((q) => q.question) : null;

    return {
      phase,
      quiz,
      quizQuestions,
      countdownEndsAt: game?.countdownEndsAt ?? null,
      hat: holder
        ? {
            playerId: holder._id,
            name: holder.name,
            colorKey: colorOf.get(holder.familyId) ?? "blau",
            photoUrl: photo.get(holder._id) ?? null,
            ageGroup: holder.ageGroup,
            changedAt: game?.hatChangedAt ?? null,
          }
        : null,
      lobbyFamilies,
      familyRanking,
      topPlayers,
      feed,
      finale,
    };
  },
});
