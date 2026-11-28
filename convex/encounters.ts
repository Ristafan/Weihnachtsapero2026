// The only module that changes encounter state (CLAUDE.md). Every mutation
// checks the current state first and is idempotent: a repeated call returns
// `{ ok: false, reason }` without a second effect.

import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { getPlayerBySession, requirePlayer } from "./lib/auth";
import { isUsable } from "./lib/draw";
import { ensureGame, getGame } from "./lib/game";
import { checkChallenge, encountersOf } from "./lib/rules";

type FinalState = "COMPLETED" | "ABORTED" | "DECLINED" | "CANCELLED" | "EXPIRED";

const fail = <R extends string>(reason: R) => ({ ok: false as const, reason });
const OK = { ok: true as const };

/**
 * Moves an open encounter to a final state: sets `endedAt`, frees both
 * players (FR-30) and cancels a pending expiry job.
 */
async function finish(
  ctx: MutationCtx,
  encounter: Doc<"encounters">,
  state: FinalState,
  { cancelJob = true }: { cancelJob?: boolean } = {},
) {
  if (cancelJob && encounter.expiryJobId && encounter.state === "PENDING") {
    await ctx.scheduler.cancel(encounter.expiryJobId);
  }
  await ctx.db.patch("encounters", encounter._id, { state, endedAt: Date.now(), expiryJobId: undefined });
  for (const playerId of [encounter.challengerId, encounter.targetId]) {
    const player = await ctx.db.get("players", playerId);
    if (player?.openEncounterId === encounter._id) {
      await ctx.db.patch("players", playerId, { openEncounterId: undefined });
    }
  }
}

/** Loads the encounter and checks the caller's role. */
async function loadForCaller(
  ctx: MutationCtx,
  sessionToken: string,
  encounterId: Id<"encounters">,
  role: "challenger" | "target" | "either",
) {
  const me = await requirePlayer(ctx, sessionToken);
  const encounter = await ctx.db.get("encounters", encounterId);
  if (!encounter) return { error: fail("not_found") };
  const isChallenger = encounter.challengerId === me._id;
  const isTarget = encounter.targetId === me._id;
  const allowed = role === "either" ? isChallenger || isTarget : role === "challenger" ? isChallenger : isTarget;
  if (!allowed) return { error: fail("not_yours") };
  return { me, encounter };
}

/** PENDING → ACTIVE, shared by `accept` and `acceptOnBehalf`. */
async function activate(ctx: MutationCtx, encounter: Doc<"encounters">) {
  if (encounter.state !== "PENDING") return fail("already_done");
  const game = await ensureGame(ctx);
  // COUNTDOWN / FAMILIENRUNDE: requests made earlier may still be accepted (spec §4).
  if (game.phase === "FINISHED") return fail("game_finished");
  if (encounter.expiryJobId) await ctx.scheduler.cancel(encounter.expiryJobId);
  await ctx.db.patch("encounters", encounter._id, {
    state: "ACTIVE",
    acceptedAt: Date.now(),
    expiryJobId: undefined,
  });
  // Usage counts only unwrapped Päckli, so declined requests don't eat `maxUses`.
  const paeckli = await ctx.db.get("paeckli", encounter.paeckliId);
  if (paeckli) await ctx.db.patch("paeckli", paeckli._id, { useCount: paeckli.useCount + 1 });
  return OK;
}

/** FR-28: pick one Päckli from the caller's offer → PENDING, expiry scheduled. */
export const request = mutation({
  args: { sessionToken: v.string(), offerId: v.id("offers"), paeckliId: v.id("paeckli") },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    const offer = await ctx.db.get("offers", args.offerId);
    if (!offer || offer.challengerId !== me._id) return fail("offer_unknown");
    if (offer.consumed) return fail("already_done");
    if (!offer.paeckliIds.includes(args.paeckliId)) return fail("offer_unknown");

    const game = await ensureGame(ctx);
    const check = await checkChallenge(ctx, game, me, offer.targetId);
    if (!check.ok) return fail(check.reason);

    const paeckli = await ctx.db.get("paeckli", args.paeckliId);
    if (!paeckli || !isUsable(paeckli)) return fail("paeckli_unavailable");
    if (paeckli.color === "red" && !check.duelAllowed) return fail("duel_not_allowed"); // §6.3

    const encounterId = await ctx.db.insert("encounters", {
      challengerId: me._id,
      targetId: offer.targetId,
      challengerFamilyId: check.challengerFamily._id,
      targetFamilyId: check.targetFamily._id,
      offeredPaeckliIds: offer.paeckliIds,
      paeckliId: paeckli._id,
      color: paeckli.color,
      value: paeckli.value,
      state: "PENDING",
      sentBack: false,
      abortVotes: [],
      voided: false,
    });
    const expiryJobId = await ctx.scheduler.runAfter(game.requestTimeoutMs, internal.encounters.expire, {
      encounterId,
    });
    await ctx.db.patch("encounters", encounterId, { expiryJobId });
    await ctx.db.patch("players", me._id, { openEncounterId: encounterId });
    await ctx.db.patch("players", offer.targetId, { openEncounterId: encounterId });
    await ctx.db.patch("offers", offer._id, { consumed: true });
    return { ok: true as const, encounterId };
  },
});

/** Challenger withdraws a pending request → CANCELLED. */
export const cancel = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadForCaller(ctx, args.sessionToken, args.encounterId, "challenger");
    if ("error" in loaded) return loaded.error;
    if (loaded.encounter.state !== "PENDING") return fail("already_done");
    await finish(ctx, loaded.encounter, "CANCELLED");
    return OK;
  },
});

/** Target declines → DECLINED. */
export const decline = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadForCaller(ctx, args.sessionToken, args.encounterId, "target");
    if ("error" in loaded) return loaded.error;
    if (loaded.encounter.state !== "PENDING") return fail("already_done");
    await finish(ctx, loaded.encounter, "DECLINED");
    return OK;
  },
});

/** Target accepts → ACTIVE. */
export const accept = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadForCaller(ctx, args.sessionToken, args.encounterId, "target");
    if ("error" in loaded) return loaded.error;
    return await activate(ctx, loaded.encounter);
  },
});

/** FR-29 dead-phone fallback: the target accepts on the challenger's phone (honor-based). */
export const acceptOnBehalf = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadForCaller(ctx, args.sessionToken, args.encounterId, "challenger");
    if ("error" in loaded) return loaded.error;
    return await activate(ctx, loaded.encounter);
  },
});

/** Scheduled 120 s after the request. A no-op unless still PENDING. */
export const expire = internalMutation({
  args: { encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const encounter = await ctx.db.get("encounters", args.encounterId);
    if (!encounter || encounter.state !== "PENDING") return null;
    await finish(ctx, encounter, "EXPIRED", { cancelJob: false }); // this job is the one running
    return null;
  },
});

/**
 * What this phone should show (§7): the open encounter shaped by role and
 * state, plus the most recently ended one for a short result toast. The
 * client decides from `endedAt` whether the toast is still fresh.
 */
export const mine = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await getPlayerBySession(ctx, args.sessionToken);
    if (!me) return null;
    const game = await getGame(ctx);
    const timeoutMs = game?.requestTimeoutMs ?? 120_000;

    const describeOther = async (playerId: Id<"players">) => {
      const other = await ctx.db.get("players", playerId);
      const family = other ? await ctx.db.get("families", other.familyId) : null;
      return {
        name: other?.name ?? "?",
        familyName: family?.name ?? "",
        colorKey: family?.colorKey ?? "blau",
      };
    };

    let open = null;
    if (me.openEncounterId) {
      const e = await ctx.db.get("encounters", me.openEncounterId);
      const p = e ? await ctx.db.get("paeckli", e.paeckliId) : null;
      if (e && p && (e.state === "PENDING" || e.state === "ACTIVE")) {
        const role = e.challengerId === me._id ? ("challenger" as const) : ("target" as const);
        const other = await describeOther(role === "challenger" ? e.targetId : e.challengerId);
        const summary = { color: p.color, topic: p.topic, value: e.value, location: p.location ?? null };
        open =
          e.state === "PENDING"
            ? {
                encounterId: e._id,
                state: "PENDING" as const,
                role,
                other,
                paeckli: summary,
                expiresAt: e._creationTime + timeoutMs,
              }
            : {
                encounterId: e._id,
                state: "ACTIVE" as const,
                role,
                other,
                paeckli: {
                  ...summary,
                  title: p.title,
                  instructions: p.instructions,
                  requiresAnswer: p.requiresAnswer,
                  answerPrompt: p.answerPrompt ?? null,
                },
                sentBack: e.sentBack,
                iVotedAbort: e.abortVotes.includes(me._id),
                otherVotedAbort: e.abortVotes.some((id) => id !== me._id),
              };
      }
    }

    let lastEnded = null;
    const ended = (await encountersOf(ctx, me._id)).filter((e) => e.endedAt !== undefined);
    const latest = ended.sort((a, b) => b.endedAt! - a.endedAt!)[0];
    if (latest) {
      const role = latest.challengerId === me._id ? ("challenger" as const) : ("target" as const);
      lastEnded = {
        encounterId: latest._id,
        state: latest.state,
        endedAt: latest.endedAt!,
        role,
        otherName: (await describeOther(role === "challenger" ? latest.targetId : latest.challengerId)).name,
      };
    }

    return { open, lastEnded };
  },
});
