import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { env, mutation, query, type MutationCtx } from "./_generated/server";
import { ageGroupValidator } from "./schema";
import { endOpenEncounterOf } from "./encounters";
import { assignFamily } from "./lib/assign";
import { createAdminSession, requireAdmin } from "./lib/auth";
import { ADMIN_CARD_BATCH, insertCard } from "./lib/cards";
import { MAX_FAMILIES, MIN_FAMILIES } from "./lib/colors";
import { addFeed } from "./lib/feed";
import { addFamilies, defaultFamilienrundeTable, ensureGame, listFamilies } from "./lib/game";
import { updateHat } from "./lib/hat";
import { familySummary, insertPlayer, isNameTaken, normalizeName } from "./lib/players";
import { photoUrlOf, replacePhoto } from "./lib/photos";
import { addPoints, type PointsEntry } from "./lib/points";

/** Constant-time string comparison (length is not secret here). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** FR-46: password from env ADMIN_PASSWORD → admin session token. */
export const login = mutation({
  args: { password: v.string() },
  handler: async (ctx, args) => {
    const expected = env.ADMIN_PASSWORD;
    if (!expected) return { ok: false as const, reason: "not_configured" as const };
    if (!safeEqual(args.password, expected)) return { ok: false as const, reason: "wrong_password" as const };
    await ensureGame(ctx);
    return { ok: true as const, adminToken: await createAdminSession(ctx) };
  },
});

/** Lets the admin UI check a stored token without throwing. */
export const whoami = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    try {
      await requireAdmin(ctx, args.adminToken);
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  },
});

/** FR-47 dashboard: phase and counts. */
export const dashboard = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ctx.db.query("game").first();
    const active = await ctx.db.query("players").withIndex("by_status", (q) => q.eq("status", "active")).take(1000);
    const gone = await ctx.db.query("players").withIndex("by_status", (q) => q.eq("status", "gone")).take(1000);
    const pending = await ctx.db.query("encounters").withIndex("by_state", (q) => q.eq("state", "PENDING")).take(1000);
    const activeEnc = await ctx.db.query("encounters").withIndex("by_state", (q) => q.eq("state", "ACTIVE")).take(1000);
    const completed = await ctx.db.query("encounters").withIndex("by_state", (q) => q.eq("state", "COMPLETED")).take(5000);
    return {
      phase: game?.phase ?? "LOBBY",
      players: { active: active.length, gone: gone.length },
      encounters: { pending: pending.length, active: activeEnc.length, completed: completed.length },
    };
  },
});

export const families = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ctx.db.query("game").first();
    return {
      familienrundeTable: game?.familienrundeTable ?? [],
      familienrundeResults: game?.familienrundeResults ?? [],
      // The admin may see points (FR-48/49); players and the TV may not.
      families: (await listFamilies(ctx)).map((f) => ({
        familyId: f._id,
        name: f.name,
        colorKey: f.colorKey,
        points: f.points,
      })),
    };
  },
});

/**
 * FR-6 / FR-48: the admin adds a player. A fresh card token is created for
 * them (never printed); the admin board shows it as a login QR code.
 * Without a family override the FR-8 algorithm assigns the family.
 */
export const addPlayer = mutation({
  args: {
    adminToken: v.string(),
    name: v.string(),
    ageGroup: ageGroupValidator,
    familyId: v.optional(v.id("families")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    await ensureGame(ctx);

    const checked = normalizeName(args.name);
    if (!checked.ok) return { ok: false as const, reason: "invalid_name" as const };
    if (await isNameTaken(ctx, checked.nameLower)) return { ok: false as const, reason: "name_taken" as const };
    if (args.familyId && !(await ctx.db.get("families", args.familyId))) {
      return { ok: false as const, reason: "unknown_family" as const };
    }

    const familyId = args.familyId ?? (await assignFamily(ctx, args.ageGroup));
    const { cardId, token: cardToken } = await insertCard(ctx, ADMIN_CARD_BATCH);
    const player = await insertPlayer(ctx, {
      name: checked.name,
      nameLower: checked.nameLower,
      ageGroup: args.ageGroup,
      familyId,
      cardToken,
    });
    await ctx.db.patch("cards", cardId, { playerId: player._id });

    return {
      ok: true as const,
      cardToken,
      baseUrl: env.PUBLIC_BASE_URL ?? null,
      playerName: player.name,
      family: await familySummary(ctx, familyId),
    };
  },
});

// ---------------------------------------------------------------------------
// FR-48 Players

/** All non-deleted players with what the admin needs (points included). */
export const players = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const families = new Map((await listFamilies(ctx)).map((f) => [f._id, f]));
    const rows = [];
    for (const status of ["active", "gone"] as const) {
      for (const p of await ctx.db.query("players").withIndex("by_status", (q) => q.eq("status", status)).take(1000)) {
        let open = null;
        if (p.openEncounterId) {
          const e = await ctx.db.get("encounters", p.openEncounterId);
          if (e) {
            const otherId = e.challengerId === p._id ? e.targetId : e.challengerId;
            open = { state: e.state, otherName: (await ctx.db.get("players", otherId))?.name ?? "?" };
          }
        }
        const family = families.get(p.familyId);
        rows.push({
          playerId: p._id,
          name: p.name,
          ageGroup: p.ageGroup,
          status: p.status,
          points: p.points,
          familyId: p.familyId,
          familyName: family?.name ?? "?",
          colorKey: family?.colorKey ?? "blau",
          cardToken: p.cardToken,
          photoUrl: await photoUrlOf(ctx, p),
          open,
        });
      }
    }
    return {
      baseUrl: env.PUBLIC_BASE_URL ?? null,
      players: rows.sort((a, b) => a.name.localeCompare(b.name, "de-CH")),
    };
  },
});

async function loadPlayer(ctx: MutationCtx, playerId: Id<"players">) {
  const player = await ctx.db.get("players", playerId);
  return player && player.status !== "deleted" ? player : null;
}

export const renamePlayer = mutation({
  args: { adminToken: v.string(), playerId: v.id("players"), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await loadPlayer(ctx, args.playerId);
    if (!player) return { ok: false as const, reason: "target_unknown" as const };
    const checked = normalizeName(args.name);
    if (!checked.ok) return { ok: false as const, reason: "invalid_name" as const };
    if (await isNameTaken(ctx, checked.nameLower, player._id)) return { ok: false as const, reason: "name_taken" as const };
    await ctx.db.patch("players", player._id, { name: checked.name, nameLower: checked.nameLower });
    return { ok: true as const };
  },
});

/** Moves a player. Personal points go with them; family points stay with the old family. */
export const movePlayer = mutation({
  args: { adminToken: v.string(), playerId: v.id("players"), familyId: v.id("families") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await loadPlayer(ctx, args.playerId);
    if (!player) return { ok: false as const, reason: "target_unknown" as const };
    if (!(await ctx.db.get("families", args.familyId))) return { ok: false as const, reason: "unknown_family" as const };
    if (player.openEncounterId) return { ok: false as const, reason: "player_busy" as const };
    await ctx.db.patch("players", player._id, { familyId: args.familyId });
    return { ok: true as const };
  },
});

/** Mark as gone (like Tschüss, with the feed event) or reactivate. */
export const setPlayerStatus = mutation({
  args: { adminToken: v.string(), playerId: v.id("players"), status: v.union(v.literal("active"), v.literal("gone")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await loadPlayer(ctx, args.playerId);
    if (!player) return { ok: false as const, reason: "target_unknown" as const };
    if (player.status === args.status) return { ok: false as const, reason: "already_done" as const };
    if (args.status === "gone") {
      await endOpenEncounterOf(ctx, player);
      await addFeed(ctx, {
        type: "player_gone",
        text: `${player.name} verabschiedet sich.`,
        familyIds: [player.familyId],
        playerIds: [player._id],
        actorId: player._id,
      });
    }
    await ctx.db.patch("players", player._id, { status: args.status });
    await updateHat(ctx);
    return { ok: true as const };
  },
});

/** Soft delete: hidden everywhere, name freed; ledger entries remain unless corrected. */
export const deletePlayer = mutation({
  args: { adminToken: v.string(), playerId: v.id("players") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await loadPlayer(ctx, args.playerId);
    if (!player) return { ok: false as const, reason: "already_done" as const };
    await endOpenEncounterOf(ctx, player);
    await replacePhoto(ctx, player, undefined); // privacy: the photo goes with the player
    await ctx.db.patch("players", player._id, { status: "deleted", openEncounterId: undefined });
    await updateHat(ctx);
    return { ok: true as const };
  },
});

// ---------------------------------------------------------------------------
// FR-49 Points correction (ledger, no feed event)

export const correctPoints = mutation({
  args: {
    adminToken: v.string(),
    playerId: v.optional(v.id("players")),
    playerDelta: v.optional(v.number()),
    familyId: v.optional(v.id("families")),
    familyDelta: v.optional(v.number()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const note = args.note.trim();
    if (!note) return { ok: false as const, reason: "note_required" as const };
    const entries: PointsEntry[] = [];
    if (args.playerId && args.playerDelta) entries.push({ playerId: args.playerId, delta: args.playerDelta });
    if (args.familyId && args.familyDelta) entries.push({ familyId: args.familyId, delta: args.familyDelta });
    if (entries.length === 0) return { ok: false as const, reason: "nothing_to_do" as const };
    if (entries.some((e) => !Number.isInteger(e.delta))) return { ok: false as const, reason: "invalid_points" as const };
    if (args.playerId && !(await loadPlayer(ctx, args.playerId))) return { ok: false as const, reason: "target_unknown" as const };
    if (args.familyId && !(await ctx.db.get("families", args.familyId))) {
      return { ok: false as const, reason: "unknown_family" as const };
    }
    await addPoints(ctx, entries, "admin", undefined, note);
    return { ok: true as const };
  },
});

// ---------------------------------------------------------------------------
// FR-50 / FR-11 Families: the count can change only in the LOBBY. Existing
// families keep name and color; shrinking removes the last ones, if empty.

export const setFamilyCount = mutation({
  args: { adminToken: v.string(), count: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    if (!Number.isInteger(args.count) || args.count < MIN_FAMILIES || args.count > MAX_FAMILIES) {
      return { ok: false as const, reason: "invalid_family_count" as const };
    }
    const game = await ensureGame(ctx);
    if (game.phase !== "LOBBY") return { ok: false as const, reason: "families_fixed" as const };
    const removed = (await listFamilies(ctx)).slice(args.count);
    for (const family of removed) {
      for (const status of ["active", "gone"] as const) {
        const member = await ctx.db
          .query("players")
          .withIndex("by_family_status", (q) => q.eq("familyId", family._id).eq("status", status))
          .first();
        if (member) return { ok: false as const, reason: "family_not_empty" as const };
      }
    }
    for (const family of removed) await ctx.db.delete("families", family._id);
    await addFamilies(ctx, args.count);
    await ctx.db.patch("game", game._id, {
      familyCount: args.count,
      familienrundeTable: defaultFamilienrundeTable(args.count),
    });
    return { ok: true as const };
  },
});

// ---------------------------------------------------------------------------
// FR-52 Feed: list including hidden events, hide/unhide

export const feed = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    return (await ctx.db.query("feed").order("desc").take(300)).map((f) => ({
      feedId: f._id,
      type: f.type,
      text: f.text,
      hidden: f.hidden,
      createdAt: f._creationTime,
    }));
  },
});

export const setFeedHidden = mutation({
  args: { adminToken: v.string(), feedId: v.id("feed"), hidden: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const event = await ctx.db.get("feed", args.feedId);
    if (!event) return { ok: false as const, reason: "not_found" as const };
    await ctx.db.patch("feed", event._id, { hidden: args.hidden });
    return { ok: true as const };
  },
});
