import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";

const MAX_ROWS = 5000;

/**
 * FR-55: the full game state as JSON, for backup and the paper fallback.
 * Session tables are left out (they are only login keys). The client adds the
 * export time and calls this once (not as a live subscription).
 */
export const exportAll = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    return {
      version: 1,
      game: await ctx.db.query("game").first(),
      families: await ctx.db.query("families").take(MAX_ROWS),
      players: await ctx.db.query("players").take(MAX_ROWS),
      cards: await ctx.db.query("cards").take(MAX_ROWS),
      paeckli: await ctx.db.query("paeckli").take(MAX_ROWS),
      encounters: await ctx.db.query("encounters").take(MAX_ROWS),
      ledger: await ctx.db.query("ledger").take(MAX_ROWS),
      feed: await ctx.db.query("feed").take(MAX_ROWS),
      photoSignups: await ctx.db.query("photoSignups").take(MAX_ROWS),
      feedback: await ctx.db.query("feedback").take(MAX_ROWS),
    };
  },
});
