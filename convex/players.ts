import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { ageGroupValidator } from "./schema";
import { assignFamily } from "./lib/assign";
import { createSession, getPlayerBySession } from "./lib/auth";
import { findCard } from "./lib/cards";
import { currentPhase, ensureGame } from "./lib/game";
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
      playerName: player.name,
      family: await familySummary(ctx, familyId),
    };
  },
});

/** Minimal "who am I" for the home screen. Returns null without a valid session. */
export const me = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const player = await getPlayerBySession(ctx, args.sessionToken);
    if (!player) return null;
    const family = await ctx.db.get("families", player.familyId);
    const members = await ctx.db
      .query("players")
      .withIndex("by_family_status", (q) => q.eq("familyId", player.familyId))
      .take(500);
    return {
      playerId: player._id,
      name: player.name,
      status: player.status,
      points: player.points,
      phase: await currentPhase(ctx),
      // Own family only: its points may be shown, members' points never (FR-19).
      family: family ? { name: family.name, colorKey: family.colorKey, points: family.points } : null,
      members: members
        .filter((m) => m.status !== "deleted")
        .map((m) => ({ playerId: m._id, name: m.name, gone: m.status === "gone", isMe: m._id === player._id }))
        .sort((a, b) => a.name.localeCompare(b.name, "de-CH")),
    };
  },
});
