import { query } from "./_generated/server";
import { getGame, listFamilies } from "./lib/game";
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
    const familyRanking = rank(families).map((f) => ({
      familyId: f._id,
      place: f.place,
      name: f.name,
      colorKey: f.colorKey,
      ...(showPoints ? { points: f.points } : {}),
    }));

    const active = await ctx.db
      .query("players")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(1000);
    const ranked = rank(active);
    const topPlayers = ranked.slice(0, TOP_N).map((p) => ({
      playerId: p._id,
      place: p.place,
      name: p.name,
      colorKey: colorOf.get(p.familyId) ?? "blau",
      hasHat: p._id === game?.hatHolderId,
      ...(showPoints ? { points: p.points } : {}),
    }));

    // Newest first; hidden events are skipped (FR-41).
    const feed = [];
    for await (const event of ctx.db.query("feed").order("desc")) {
      if (!event.hidden) feed.push({ feedId: event._id, text: event.text, createdAt: event._creationTime });
      if (feed.length >= FEED_LINES) break;
    }

    const holder = game?.hatHolderId ? active.find((p) => p._id === game.hatHolderId) : undefined;

    // Finale reveal (FR-45): step 1..F = families from last to first, F+1 = winner, F+2 = Danke.
    let finale = null;
    if (showPoints) {
      const winner = ranked[0] ?? null;
      finale = {
        step: game?.finaleStep ?? 0,
        familiesLastToFirst: [...familyRanking].reverse(),
        winners: winner ? ranked.filter((p) => p.points === winner.points).map((p) => ({ name: p.name, points: p.points, colorKey: colorOf.get(p.familyId) ?? "blau" })) : [],
      };
    }

    return {
      phase,
      countdownEndsAt: game?.countdownEndsAt ?? null,
      hat: holder ? { name: holder.name, changedAt: game?.hatChangedAt ?? null } : null,
      familyRanking,
      topPlayers,
      feed,
      finale,
    };
  },
});
