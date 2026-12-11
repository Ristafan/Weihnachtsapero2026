// FR-61 feedback on the evening at /feedback. Anonymous by design: no session
// token, nothing links an entry to a player. A name is optional free text.

import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import {
  FEEDBACK_ANSWER_MAX,
  FEEDBACK_NAME_MAX,
  OPEN_QUESTIONS,
  SCALE_QUESTIONS,
} from "./lib/feedbackQuestions";

const MAX_ENTRIES = 500; // guard against a runaway client; the party has ~25 guests
const CLIENT_ID = /^[A-Za-z0-9-]{8,64}$/;

const fail = <R extends string>(reason: R) => ({ ok: false as const, reason });

/**
 * Saves one feedback. Every field is optional, but at least one must be
 * filled. `clientId` is random per form: a double tap or a retry after a
 * lost connection saves the entry only once.
 */
export const submit = mutation({
  args: {
    clientId: v.string(),
    name: v.optional(v.string()),
    ratings: v.record(v.string(), v.number()),
    answers: v.record(v.string(), v.string()),
  },
  handler: async (ctx, args) => {
    if (!CLIENT_ID.test(args.clientId)) return fail("invalid_feedback");
    const existing = await ctx.db
      .query("feedback")
      .withIndex("by_client", (q) => q.eq("clientId", args.clientId))
      .unique();
    if (existing) return { ok: true as const };

    const ratings: Record<string, number> = {};
    for (const [key, value] of Object.entries(args.ratings)) {
      if (!SCALE_QUESTIONS.some((q) => q.key === key)) return fail("invalid_feedback");
      if (!Number.isInteger(value) || value < 1 || value > 5) return fail("invalid_feedback");
      ratings[key] = value;
    }
    const answers: Record<string, string> = {};
    for (const [key, raw] of Object.entries(args.answers)) {
      if (!OPEN_QUESTIONS.some((q) => q.key === key)) return fail("invalid_feedback");
      const text = raw.trim();
      if (text.length > FEEDBACK_ANSWER_MAX) return fail("feedback_too_long");
      if (text) answers[key] = text;
    }
    const name = args.name?.trim() ?? "";
    if (name.length > FEEDBACK_NAME_MAX) return fail("feedback_too_long");
    if (Object.keys(ratings).length === 0 && Object.keys(answers).length === 0) return fail("feedback_empty");

    const count = (await ctx.db.query("feedback").take(MAX_ENTRIES)).length;
    if (count >= MAX_ENTRIES) return fail("feedback_full");

    await ctx.db.insert("feedback", { clientId: args.clientId, name: name || undefined, ratings, answers });
    return { ok: true as const };
  },
});

/** Admin tab "Feedback": all entries, newest first. */
export const adminList = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const rows = await ctx.db.query("feedback").order("desc").take(MAX_ENTRIES);
    return rows.map((r) => ({
      feedbackId: r._id,
      createdAt: r._creationTime,
      name: r.name ?? null,
      ratings: r.ratings,
      answers: r.answers,
    }));
  },
});

/** Removes one entry (e.g. a test). Idempotent. */
export const remove = mutation({
  args: { adminToken: v.string(), feedbackId: v.id("feedback") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    if (await ctx.db.get("feedback", args.feedbackId)) await ctx.db.delete("feedback", args.feedbackId);
    return { ok: true as const };
  },
});
