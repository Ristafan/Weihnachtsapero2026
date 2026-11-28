import { v } from "convex/values";
import { env, mutation, query } from "./_generated/server";
import { ageGroupValidator } from "./schema";
import { assignFamily } from "./lib/assign";
import { ADMIN_CARD_BATCH, insertCard } from "./lib/cards";
import { createAdminSession, requireAdmin } from "./lib/auth";
import { ensureGame, listFamilies } from "./lib/game";
import { familySummary, insertPlayer, isNameTaken, normalizeName } from "./lib/players";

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
