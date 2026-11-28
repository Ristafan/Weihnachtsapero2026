import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { addFeed } from "./lib/feed";
import { ensureGame, getGame } from "./lib/game";

/** Public game status for the phase banner and countdown (T). */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const game = await getGame(ctx);
    return {
      phase: game?.phase ?? ("LOBBY" as const),
      countdownEndsAt: game?.countdownEndsAt ?? null,
      familyCount: game?.familyCount ?? null,
    };
  },
});

/** "Spiel starten": LOBBY → RUNNING (§9). */
export const start = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "LOBBY") return { ok: false as const, reason: "wrong_phase" as const };
    await ctx.db.patch("game", game._id, { phase: "RUNNING" });
    await addFeed(ctx, { type: "game_started", text: "Das Spiel hat begonnen. Viel Spass!" });
    return { ok: true as const };
  },
});
