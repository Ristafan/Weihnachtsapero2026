import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { ageGroupValidator } from "./schema";
import { assignFamily } from "./lib/assign";
import { endOpenEncounterOf } from "./encounters";
import { createSession, getPlayerBySession, requirePlayer } from "./lib/auth";
import { findCard } from "./lib/cards";
import { addFeed } from "./lib/feed";
import { updateHat } from "./lib/hat";
import { ensureGame, getGame } from "./lib/game";
import { photoUrlOf } from "./lib/photos";
import { familySummary, insertPlayer, isNameTaken, normalizeName } from "./lib/players";

/**
 * FR-7/8/10: register on an unclaimed card. One transaction: validate,
 * assign a family, insert the player, claim the card, create a session.
 * Expected failures return `{ ok: false, reason }` instead of throwing.
 */
export const register = mutation({
  args: {
    cardToken: v.string(),
    name: v.string(),
    ageGroup: ageGroupValidator,
  },
  handler: async (ctx, args) => {
    const game = await ensureGame(ctx);
    if (game.phase === "FINISHED") return { ok: false as const, reason: "registration_closed" as const };

    const card = await findCard(ctx, args.cardToken);
    if (!card) return { ok: false as const, reason: "card_unknown" as const };
    if (card.playerId) return { ok: false as const, reason: "card_claimed" as const };

    const checked = normalizeName(args.name);
    if (!checked.ok) return { ok: false as const, reason: "invalid_name" as const };
    if (await isNameTaken(ctx, checked.nameLower)) {
      return { ok: false as const, reason: "name_taken" as const };
    }

    const familyId = await assignFamily(ctx, args.ageGroup);
    const player = await insertPlayer(ctx, {
      name: checked.name,
      nameLower: checked.nameLower,
      ageGroup: args.ageGroup,
      familyId,
      cardToken: card.token,
    });
    await ctx.db.patch("cards", card._id, { playerId: player._id });
    const sessionToken = await createSession(ctx, player._id);

    return {
      ok: true as const,
      sessionToken,
      playerId: player._id,
      playerName: player.name,
      family: await familySummary(ctx, familyId),
    };
  },
});

/**
 * FR-21 Tschüss: status gone. Open encounters end without points, the player
 * leaves challenge lists and the top 5, their points stay, the hat moves on.
 */
export const leave = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    if (me.status !== "active") return { ok: false as const, reason: "already_done" as const };
    await endOpenEncounterOf(ctx, me);
    await ctx.db.patch("players", me._id, { status: "gone" });
    await addFeed(ctx, {
      type: "player_gone",
      text: `${me.name} verabschiedet sich.`,
      familyIds: [me.familyId],
      playerIds: [me._id],
      actorId: me._id,
    });
    await updateHat(ctx);
    return { ok: true as const };
  },
});

const FAMILY_FEED_SCAN = 80;
const FAMILY_FEED_LINES = 15;

/** The player's own view: profile, own family, members, family chat. Null without a valid session. */
export const me = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const player = await getPlayerBySession(ctx, args.sessionToken);
    if (!player) return null;
    const game = await getGame(ctx);
    const isLeader = game?.hatHolderId === player._id;
    const family = await ctx.db.get("families", player.familyId);
    const members = await ctx.db
      .query("players")
      .withIndex("by_family_status", (q) => q.eq("familyId", player.familyId))
      .take(500);

    // FR-20: events involving this family plus game-wide ones (no family), newest
    // last like a chat. The actor is the "sender"; none means a system message.
    const events = (await ctx.db.query("feed").order("desc").take(FAMILY_FEED_SCAN))
      .filter((f) => !f.hidden && (f.familyIds.length === 0 || f.familyIds.includes(player.familyId)))
      .slice(0, FAMILY_FEED_LINES)
      .reverse();
    const actorIds = [...new Set(events.flatMap((f) => (f.actorId ? [f.actorId] : [])))];
    const actors = new Map<Id<"players">, { name: string; colorKey: string; photoUrl: string | null }>();
    for (const id of actorIds) {
      const actor = await ctx.db.get("players", id);
      const actorFamily = actor ? await ctx.db.get("families", actor.familyId) : null;
      if (actor && actor.status !== "deleted") actors.set(id, { name: actor.name, colorKey: actorFamily?.colorKey ?? "blau", photoUrl: await photoUrlOf(ctx, actor) });
    }

    return {
      playerId: player._id,
      name: player.name,
      status: player.status,
      points: player.points,
      phase: game?.phase ?? "LOBBY",
      photoUrl: await photoUrlOf(ctx, player),
      // FR-36a: own leader status only (the hat holder is public on the TV anyway).
      isLeader: isLeader,
      leaderSince: isLeader ? (game?.hatChangedAt ?? null) : null,
      // Own family only: its points may be shown, members' points never (FR-19).
      family: family ? { name: family.name, colorKey: family.colorKey, points: family.points } : null,
      members: (
        await Promise.all(
          members
            .filter((m) => m.status !== "deleted")
            .map(async (m) => ({
              playerId: m._id,
              name: m.name,
              gone: m.status === "gone",
              isMe: m._id === player._id,
              hasHat: m._id === game?.hatHolderId,
              photoUrl: await photoUrlOf(ctx, m),
            })),
        )
      ).sort((a, b) => a.name.localeCompare(b.name, "de-CH")),
      feed: events.map((f) => {
        const actor = f.actorId ? actors.get(f.actorId) : undefined;
        return {
          feedId: f._id,
          type: f.type,
          text: f.text,
          createdAt: f._creationTime,
          actor: actor && f.actorId ? { playerId: f.actorId, ...actor, isMe: f.actorId === player._id } : null,
        };
      }),
    };
  },
});
