import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { abortAllOpen } from "./encounters";
import { requireAdmin } from "./lib/auth";
import { ADMIN_CARD_BATCH } from "./lib/cards";
import { colorByKey, defaultFamilyName } from "./lib/colors";
import { addFeed } from "./lib/feed";
import { finaleStages, podium } from "./lib/finale";
import { quizOpen } from "./lib/quiz";
import { ensureGame, getGame, listFamilies } from "./lib/game";
import { addPoints } from "./lib/points";

const MAX_ROWS = 5000;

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

const wrongPhase = { ok: false as const, reason: "wrong_phase" as const };

/** "Spiel starten": LOBBY → RUNNING (§9). */
export const start = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "LOBBY") return wrongPhase;
    await ctx.db.patch("game", game._id, { phase: "RUNNING" });
    await addFeed(ctx, { type: "game_started", text: "Das Spiel hat begonnen. Viel Spass!" });
    return { ok: true as const };
  },
});

/** FR-42 "Finale Familienrunde": RUNNING → COUNTDOWN with a server-side end time. */
export const startCountdown = mutation({
  args: { adminToken: v.string(), minutes: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "RUNNING") return wrongPhase;
    if (!Number.isFinite(args.minutes) || args.minutes < 0.5 || args.minutes > 120) {
      return { ok: false as const, reason: "invalid_minutes" as const };
    }
    const countdownEndsAt = Date.now() + Math.round(args.minutes * 60_000);
    const countdownJobId = await ctx.scheduler.runAt(countdownEndsAt, internal.game.enterFamilienrunde, {});
    await ctx.db.patch("game", game._id, { phase: "COUNTDOWN", countdownEndsAt, countdownJobId });
    const minutes = Math.round(args.minutes);
    await addFeed(ctx, {
      type: "countdown_started",
      text: `Die Familienrunde startet in ${minutes} ${minutes === 1 ? "Minute" : "Minuten"}. Keine neuen Herausforderungen mehr.`,
    });
    return { ok: true as const };
  },
});

/** FR-43: COUNTDOWN → FAMILIENRUNDE when the countdown reaches 0. No-op otherwise. */
export const enterFamilienrunde = internalMutation({
  args: {},
  handler: async (ctx) => {
    const game = await getGame(ctx);
    if (game?.phase !== "COUNTDOWN") return null;
    await ctx.db.patch("game", game._id, { phase: "FAMILIENRUNDE", countdownJobId: undefined });
    return null;
  },
});

export const FAMILIENRUNDE_GAMES = 3;

/**
 * FR-44: the Familienrunde has 3 games, each entered on its own (placement +
 * points per family) and correctable: entering a game again books only the
 * difference. Game 3 (the quiz) needs games 1 and 2. `finish` ends the game.
 * Accepted in COUNTDOWN too, in case the game master starts early; open
 * encounters are aborted.
 */
export const submitFamilienrunde = mutation({
  args: {
    adminToken: v.string(),
    game: v.number(),
    entries: v.array(v.object({ familyId: v.id("families"), place: v.number(), points: v.number() })),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "FAMILIENRUNDE" && game.phase !== "COUNTDOWN") return wrongPhase;
    if (!Number.isInteger(args.game) || args.game < 1 || args.game > FAMILIENRUNDE_GAMES) {
      return { ok: false as const, reason: "invalid_results" as const };
    }

    const families = await listFamilies(ctx);
    const ids = new Set(args.entries.map((e) => e.familyId));
    const complete = families.length === args.entries.length && families.every((f) => ids.has(f._id));
    const valid = args.entries.every(
      (e) => Number.isInteger(e.points) && Number.isInteger(e.place) && e.place >= 1 && e.place <= families.length,
    );
    if (!complete || !valid) return { ok: false as const, reason: "invalid_results" as const };

    const results = game.familienrundeResults ?? [];
    if (args.game === FAMILIENRUNDE_GAMES && !quizOpen({ ...game, phase: "FAMILIENRUNDE" })) {
      return { ok: false as const, reason: "games_missing" as const };
    }

    if (game.countdownJobId) await ctx.scheduler.cancel(game.countdownJobId);
    await abortAllOpen(ctx);

    // Book only the difference to an earlier entry of the same game.
    const previous = new Map((results.find((r) => r.game === args.game)?.entries ?? []).map((e) => [e.familyId, e.points]));
    await addPoints(
      ctx,
      args.entries.map((e) => ({ familyId: e.familyId, delta: e.points - (previous.get(e.familyId) ?? 0) })),
      "familienrunde",
      `familienrunde-${args.game}`,
    );

    const nameOf = new Map(families.map((f) => [f._id, f.name]));
    const summary = [...args.entries]
      .sort((a, b) => a.place - b.place)
      .map((e) => `${e.place}. ${nameOf.get(e.familyId)}`)
      .join(", ");
    await addFeed(ctx, {
      type: "familienrunde_result",
      text: `Familienrunde, Spiel ${args.game}${previous.size > 0 ? " (korrigiert)" : ""}: ${summary}.`,
      familyIds: families.map((f) => f._id),
    });

    const familienrundeResults = [...results.filter((r) => r.game !== args.game), { game: args.game, entries: args.entries }].sort(
      (a, b) => a.game - b.game,
    );
    await ctx.db.patch("game", game._id, { phase: "FAMILIENRUNDE", countdownJobId: undefined, familienrundeResults });
    return { ok: true as const };
  },
});

/** FR-44: all three games entered → FINISHED; the finale reveal can start. */
export const finish = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "FAMILIENRUNDE") return wrongPhase;
    const done = new Set((game.familienrundeResults ?? []).map((r) => r.game));
    for (let g = 1; g <= FAMILIENRUNDE_GAMES; g++) if (!done.has(g)) return { ok: false as const, reason: "games_missing" as const };
    await abortAllOpen(ctx);
    await ctx.db.patch("game", game._id, { phase: "FINISHED", finaleStep: 0, quizStep: 0 });
    await addFeed(ctx, { type: "game_finished", text: "Das Spiel ist vorbei. Danke fürs Mitspielen!" });
    return { ok: true as const };
  },
});

/** FR-45: step the finale reveal through `finaleStages` (lib/finale.ts). */
export const finaleStep = mutation({
  args: { adminToken: v.string(), direction: v.union(v.literal("next"), v.literal("back")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.phase !== "FINISHED") return wrongPhase;
    const active = await ctx.db
      .query("players")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(1000);
    const families = await listFamilies(ctx);
    const last = finaleStages(families.length, podium(active).map((p) => p.place)).length - 1;
    const step = Math.min(last, Math.max(0, game.finaleStep + (args.direction === "next" ? 1 : -1)));
    await ctx.db.patch("game", game._id, { finaleStep: step });
    return { ok: true as const, step, last };
  },
});

/**
 * Admin "Reset game" for testing (§4, §9): wipes players, sessions,
 * encounters, offers, ledger and feed; resets families, cards and Päckli
 * usage; back to LOBBY. Keeps the Päckli pool, cards and admin sessions.
 */
export const reset = mutation({
  args: { adminToken: v.string(), confirm: v.literal("RESET") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const game = await ensureGame(ctx);
    if (game.countdownJobId) await ctx.scheduler.cancel(game.countdownJobId);

    // Privacy (§8): profile photos are deleted along with the players.
    for (const p of await ctx.db.query("players").take(MAX_ROWS)) {
      if (p.photoId && (await ctx.db.system.get("_storage", p.photoId))) await ctx.storage.delete(p.photoId);
    }
    // FR-60: emails belong to the players and go with them.
    for (const table of ["sessions", "offers", "ledger", "feed", "photoSignups", "players"] as const) {
      for (const row of await ctx.db.query(table).take(MAX_ROWS)) await ctx.db.delete(table, row._id);
    }
    for (const e of await ctx.db.query("encounters").take(MAX_ROWS)) {
      if (e.expiryJobId && e.state === "PENDING") await ctx.scheduler.cancel(e.expiryJobId);
      await ctx.db.delete("encounters", e._id);
    }
    for (const card of await ctx.db.query("cards").take(MAX_ROWS)) {
      if (card.printBatch === ADMIN_CARD_BATCH) await ctx.db.delete("cards", card._id);
      else if (card.playerId) await ctx.db.patch("cards", card._id, { playerId: undefined });
    }
    const names: string[] = [];
    for (const family of await listFamilies(ctx)) {
      const name = defaultFamilyName(colorByKey(family.colorKey), names);
      names.push(name);
      await ctx.db.patch("families", family._id, {
        name,
        points: 0,
        duelUnlocked: false,
      });
    }
    for (const p of await ctx.db.query("paeckli").take(MAX_ROWS)) {
      if (p.useCount !== 0) await ctx.db.patch("paeckli", p._id, { useCount: 0 });
    }
    await ctx.db.patch("game", game._id, {
      phase: "LOBBY",
      countdownEndsAt: undefined,
      countdownJobId: undefined,
      finaleStep: 0,
      hatHolderId: undefined,
      hatChangedAt: undefined,
      familienrundeResults: undefined,
      quizStep: undefined,
    });
    return { ok: true as const };
  },
});
