import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getPlayerBySession, requireAdmin } from "./lib/auth";
import { ensureGame, getGame } from "./lib/game";
import { QUIZ_QUESTIONS, quizAnswers, quizOpen } from "./lib/quiz";

// FR-44a: the quiz (Familienrunde game 3). The admin sees all answers with
// every family's value; the TV reveals them one question at a time.

/** Admin: the full answer sheet, any time. */
export const answers = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ctx.db.query("game").first();
    return { step: game?.quizStep ?? 0, answers: await quizAnswers(ctx) };
  },
});

/**
 * Player: the ten questions once games 1 and 2 are entered (for families who
 * can't see the TV), plus the answers the admin has revealed so far. Point
 * details stay off the phones like on the TV.
 */
export const forPlayer = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await getPlayerBySession(ctx, args.sessionToken);
    const game = await getGame(ctx);
    if (!me || !game || !quizOpen(game)) return null;
    const step = game.quizStep ?? 0;
    const answers = step > 0 ? await quizAnswers(ctx) : [];
    return {
      step,
      questions: QUIZ_QUESTIONS.map((q, i) => {
        const a = i < step ? answers[i] : undefined;
        return {
          key: q.key,
          question: q.question,
          answer: a ? { winners: a.winners, detail: a.aboutPoints ? null : a.detail, at: a.at ?? null } : null,
        };
      }),
    };
  },
});

/** Admin: next / previous question on the TV, or hide (step 0). */
export const step = mutation({
  args: { adminToken: v.string(), to: v.union(v.literal("next"), v.literal("back"), v.literal("hide")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "FAMILIENRUNDE") return { ok: false as const, reason: "wrong_phase" as const };
    const total = (await quizAnswers(ctx)).length;
    const current = game.quizStep ?? 0;
    const next = args.to === "hide" ? 0 : Math.min(total, Math.max(0, current + (args.to === "next" ? 1 : -1)));
    await ctx.db.patch("game", game._id, { quizStep: next });
    return { ok: true as const, step: next, total };
  },
});
