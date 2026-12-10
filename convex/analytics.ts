import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { getGame, listFamilies } from "./lib/game";

const MAX_ROWS = 5000;

/**
 * Admin analytics (end-of-game presentation): family points over time from
 * the ledger, plus a few counts. Admin only, since it contains points.
 */
export const overview = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    return await buildOverview(ctx);
  },
});

/**
 * The same analytics for the TV's last finale screen (FR-45). Public, so only
 * once the game is FINISHED: points are public from then on (FR-37).
 */
export const tv = query({
  args: {},
  handler: async (ctx) => {
    const game = await getGame(ctx);
    if (game?.phase !== "FINISHED") return null;
    return await buildOverview(ctx);
  },
});

async function buildOverview(ctx: QueryCtx) {
  const families = await listFamilies(ctx);
  const familyIds = new Set<Id<"families">>(families.map((f) => f._id));

  const ledger = await ctx.db.query("ledger").take(MAX_ROWS);
  const familyEvents = ledger
    .filter((l) => l.familyId && familyIds.has(l.familyId))
    .map((l) => ({ t: l._creationTime, familyId: l.familyId!, delta: l.delta, reason: l.reason }));

  const started = await ctx.db
    .query("feed")
    .filter((q) => q.eq(q.field("type"), "game_started"))
    .first();
  const startAt = started?._creationTime ?? familyEvents[0]?.t ?? null;

  const encounters = await ctx.db.query("encounters").take(MAX_ROWS);
  const completed = encounters.filter((e) => e.state === "COMPLETED" && !e.voided);

  const players = await ctx.db.query("players").take(MAX_ROWS);
  const nameOf = new Map(players.map((p) => [p._id, p.name]));
  const playedBy = new Map<Id<"players">, number>();
  for (const e of completed) {
    for (const id of [e.challengerId, e.targetId]) playedBy.set(id, (playedBy.get(id) ?? 0) + 1);
  }
  const mostActive = [...playedBy]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => ({ name: nameOf.get(id) ?? "?", count }));

  const paeckli = await ctx.db.query("paeckli").take(MAX_ROWS);
  const favourites = paeckli
    .filter((p) => p.useCount > 0)
    .sort((a, b) => b.useCount - a.useCount)
    .slice(0, 5)
    .map((p) => ({ title: p.title, color: p.color, count: p.useCount }));

  return {
    startAt,
    families: families.map((f) => ({ familyId: f._id, name: f.name, colorKey: f.colorKey, points: f.points })),
    familyEvents: familyEvents.sort((a, b) => a.t - b.t),
    counts: {
      completed: completed.length,
      greenSuccess: completed.filter((e) => e.result === "success").length,
      greenFail: completed.filter((e) => e.result === "fail").length,
      duels: completed.filter((e) => e.color === "red").length,
      declinedOrExpired: encounters.filter((e) => e.state === "DECLINED" || e.state === "EXPIRED").length,
      players: players.filter((p) => p.status !== "deleted").length,
    },
    mostActive,
    favourites,
  };
}
