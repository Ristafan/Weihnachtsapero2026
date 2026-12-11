// FR-59 personal final screen ("Rückblick") and FR-60 photos of the evening.
// The phone gets its own stats only once the TV shows the last finale
// screen (analytics), so the reveal isn't spoiled. Points are public from
// FINISHED on (FR-37); a phone still only receives its own player's stats.

import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { getPlayerBySession, requireAdmin, requirePlayer } from "./lib/auth";
import { finaleAtAnalytics } from "./lib/finale";
import { ensureGame, getGame, listFamilies } from "./lib/game";
import { rank } from "./lib/ranking";
import { encountersOf } from "./lib/rules";

const MAX_EMAIL = 254;
const MAX_URL = 500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fail = <R extends string>(reason: R) => ({ ok: false as const, reason });

/** Most frequent key and its count, or null. Ties: the first one seen. */
function mostFrequent<K>(keys: K[]): { key: K; count: number } | null {
  const counts = new Map<K, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  let best: { key: K; count: number } | null = null;
  for (const [key, count] of counts) if (!best || count > best.count) best = { key, count };
  return best;
}

async function statsFor(ctx: QueryCtx, me: Doc<"players">) {
  const mine = (await encountersOf(ctx, me._id)).filter((e) => e.state === "COMPLETED" && !e.voided);
  const otherOf = (e: Doc<"encounters">) => (e.challengerId === me._id ? e.targetId : e.challengerId);
  const otherFamilyOf = (e: Doc<"encounters">) => (e.challengerId === me._id ? e.targetFamilyId : e.challengerFamilyId);
  const green = mine.filter((e) => e.color === "green");
  const red = mine.filter((e) => e.color === "red");

  const topOpponent = mostFrequent(mine.map(otherOf));
  const opponent = topOpponent && topOpponent.count >= 2 ? await ctx.db.get("players", topOpponent.key) : null;

  const topics: string[] = [];
  for (const e of mine) {
    const p = await ctx.db.get("paeckli", e.paeckliId);
    if (p) topics.push(p.topic);
  }
  const topTopic = mostFrequent(topics);

  const active = await ctx.db
    .query("players")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .take(1000);
  const myPlace = rank(active).find((p) => p._id === me._id)?.place ?? null;
  const families = rank(await listFamilies(ctx));
  const family = families.find((f) => f._id === me.familyId);

  return {
    points: me.points,
    place: myPlace,
    playerCount: active.length,
    family: family ? { name: family.name, colorKey: family.colorKey, place: family.place, familyCount: families.length } : null,
    played: mine.length,
    started: mine.filter((e) => e.challengerId === me._id).length,
    challenged: mine.filter((e) => e.targetId === me._id).length,
    greenDone: green.filter((e) => e.result === "success").length,
    greenFailed: green.filter((e) => e.result === "fail").length,
    duelsWon: red.filter((e) => e.winnerId === me._id).length,
    duelsLost: red.filter((e) => e.loserId === me._id).length,
    opponents: new Set(mine.map(otherOf)).size,
    familiesMet: new Set(mine.map(otherFamilyOf)).size,
    topOpponent: opponent && topOpponent ? { name: opponent.name, count: topOpponent.count } : null,
    topTopic: topTopic && topTopic.count >= 2 ? { topic: topTopic.key, count: topTopic.count } : null,
    answers: mine.flatMap((e) => (e.answer ? [e.answer] : [])).slice(0, 3),
  };
}

async function signupOf(ctx: QueryCtx, playerId: Id<"players">) {
  return await ctx.db
    .query("photoSignups")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .unique();
}

/** FR-59: own final screen; null until the TV shows the analytics. */
export const mine = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await getPlayerBySession(ctx, args.sessionToken);
    if (!me || me.status === "deleted") return null;
    const game = await getGame(ctx);
    if (!(await finaleAtAnalytics(ctx, game))) return null;
    const signup = await signupOf(ctx, me._id);
    return {
      name: me.name,
      ageGroup: me.ageGroup,
      stats: await statsFor(ctx, me),
      photos: {
        shareUrl: game?.photoShareUrl ?? null,
        // null = not answered yet → the phone asks first (FR-60).
        answer: signup
          ? { email: signup.email ?? null, uploadOpened: signup.uploadOpened, declined: signup.declined }
          : null,
      },
    };
  },
});

/**
 * FR-60: "Fotos hochladen" (upload + receive), "Nur Fotos erhalten" or
 * "Nein, danke". Upload and receive need an email. Declining never drops an
 * email given before.
 */
export const savePhotoChoice = mutation({
  args: {
    sessionToken: v.string(),
    choice: v.union(v.literal("upload"), v.literal("receive"), v.literal("decline")),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    const game = await getGame(ctx);
    if (game?.phase !== "FINISHED") return fail("wrong_phase");
    const existing = await signupOf(ctx, me._id);

    if (args.choice === "decline") {
      if (!existing) await ctx.db.insert("photoSignups", { playerId: me._id, uploadOpened: false, declined: true });
      return { ok: true as const };
    }
    const email = args.email?.trim() ?? "";
    if (email.length > MAX_EMAIL || !EMAIL.test(email)) return fail("invalid_email");
    const fields = {
      email,
      uploadOpened: args.choice === "upload" || (existing?.uploadOpened ?? false),
      declined: false,
    };
    if (existing) await ctx.db.patch("photoSignups", existing._id, fields);
    else await ctx.db.insert("photoSignups", { playerId: me._id, ...fields });
    return { ok: true as const };
  },
});

/** FR-60 admin: everyone who answered, with name, family and email. */
export const adminList = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await getGame(ctx);
    const rows = [];
    for (const s of await ctx.db.query("photoSignups").take(1000)) {
      const player = await ctx.db.get("players", s.playerId);
      if (!player || player.status === "deleted") continue;
      const family = await ctx.db.get("families", player.familyId);
      rows.push({
        signupId: s._id,
        name: player.name,
        familyName: family?.name ?? "?",
        email: s.email ?? null,
        uploadOpened: s.uploadOpened,
        declined: s.declined,
      });
    }
    rows.sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
    return { shareUrl: game?.photoShareUrl ?? null, rows };
  },
});

/** FR-60 admin: the upload link (a kDrive upload folder at Infomaniak); empty removes it. */
export const setShareUrl = mutation({
  args: { adminToken: v.string(), url: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const url = args.url.trim();
    if (url && (url.length > MAX_URL || !/^https:\/\/\S+$/.test(url))) return fail("invalid_url");
    const game = await ensureGame(ctx);
    await ctx.db.patch("game", game._id, { photoShareUrl: url || undefined });
    return { ok: true as const };
  },
});
