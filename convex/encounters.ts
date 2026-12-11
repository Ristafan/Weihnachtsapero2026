// The only module that changes encounter state (CLAUDE.md). Every mutation
// checks the current state first and is idempotent: a repeated call returns
// `{ ok: false, reason }` without a second effect.

import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { getPlayerBySession, requireAdmin, requirePlayer } from "./lib/auth";
import { availablePaeckli, eligibilityFor, ineligibleReason, isEligible, pickReplacement, seenPaeckli } from "./lib/draw";
import { DEFAULT_TEMPLATES, addFeed, render } from "./lib/feed";
import { ensureGame, getGame } from "./lib/game";
import { photoUrlOf } from "./lib/photos";
import { addPoints } from "./lib/points";
import { checkChallenge, encountersOf } from "./lib/rules";

export const ANSWER_MAX_LENGTH = 100;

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

/**
 * Ends a player's open encounter because they leave (Tschüss, admin gone/delete):
 * PENDING → CANCELLED (they challenged) or DECLINED (they were challenged),
 * ACTIVE → ABORTED. No points change.
 */
export async function endOpenEncounterOf(ctx: MutationCtx, player: Doc<"players">): Promise<void> {
  if (!player.openEncounterId) return;
  const encounter = await ctx.db.get("encounters", player.openEncounterId);
  if (!encounter) return;
  if (encounter.state === "PENDING") {
    await finish(ctx, encounter, encounter.challengerId === player._id ? "CANCELLED" : "DECLINED");
  } else if (encounter.state === "ACTIVE") {
    await finish(ctx, encounter, "ABORTED");
  }
}

/**
 * FR-44: when the game finishes, every still-open encounter is aborted.
 * Returns how many were aborted.
 */
export async function abortAllOpen(ctx: MutationCtx): Promise<number> {
  let count = 0;
  for (const state of ["PENDING", "ACTIVE"] as const) {
    const open = await ctx.db
      .query("encounters")
      .withIndex("by_state", (q) => q.eq("state", state))
      .take(1000);
    for (const encounter of open) {
      await finish(ctx, encounter, "ABORTED");
      count++;
    }
  }
  return count;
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
    if (!paeckli) return fail("paeckli_unavailable");
    // `exclusive` / `oncePerPlayer`: checked and locked in this transaction (the
    // new PENDING encounter is the lock), so concurrent picks can't both pass.
    const pairEncounters = [...(await encountersOf(ctx, me._id)), ...(await encountersOf(ctx, offer.targetId))];
    const unavailable = ineligibleReason(paeckli, await eligibilityFor(ctx, pairEncounters, me._id, offer.targetId));
    if (unavailable) return fail(unavailable);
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

/** Loads an ACTIVE encounter for either participant; FINISHED auto-aborts everything. */
async function loadActive(ctx: MutationCtx, sessionToken: string, encounterId: Id<"encounters">) {
  const loaded = await loadForCaller(ctx, sessionToken, encounterId, "either");
  if ("error" in loaded) return loaded;
  if (loaded.encounter.state !== "ACTIVE") return { error: fail("already_done") };
  const game = await ensureGame(ctx);
  if (game.phase === "FINISHED") return { error: fail("game_finished") };
  return loaded;
}

/** Names for feed templates. */
async function feedNames(ctx: MutationCtx, e: Doc<"encounters">) {
  const [a, b, familyA, familyB] = await Promise.all([
    ctx.db.get("players", e.challengerId),
    ctx.db.get("players", e.targetId),
    ctx.db.get("families", e.challengerFamilyId),
    ctx.db.get("families", e.targetFamilyId),
  ]);
  return { a: a?.name ?? "?", b: b?.name ?? "?", familyA: familyA?.name ?? "?", familyB: familyB?.name ?? "?" };
}

/** Send back (once): swap in another Päckli of the same color and value (§6.5). */
export const sendBack = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadActive(ctx, args.sessionToken, args.encounterId);
    if ("error" in loaded) return loaded.error;
    const { encounter } = loaded;
    if (encounter.sentBack) return fail("already_sent_back");

    const pairEncounters = [
      ...(await encountersOf(ctx, encounter.challengerId)),
      ...(await encountersOf(ctx, encounter.targetId)),
    ];
    const seen = seenPaeckli(pairEncounters);
    const eligibility = await eligibilityFor(ctx, pairEncounters, encounter.challengerId, encounter.targetId);
    const pool = (await availablePaeckli(ctx, encounter.color)).filter((p) => isEligible(p, eligibility));
    const replacement = pickReplacement(pool, encounter, seen);
    if (!replacement) return fail("no_replacement");

    await ctx.db.patch("encounters", encounter._id, {
      paeckliId: replacement._id,
      value: replacement.value,
      sentBack: true,
      abortVotes: [],
    });
    // Usage counts unwrapped Päckli: move the count from the old to the new one.
    const old = await ctx.db.get("paeckli", encounter.paeckliId);
    if (old) await ctx.db.patch("paeckli", old._id, { useCount: Math.max(0, old.useCount - 1) });
    await ctx.db.patch("paeckli", replacement._id, { useCount: replacement.useCount + 1 });
    return OK;
  },
});

/**
 * Completes a green encounter: result, points for both players and families
 * on success, feed event. Shared by the players' buttons and admin "resolve".
 */
async function completeGreen(
  ctx: MutationCtx,
  encounter: Doc<"encounters">,
  success: boolean,
  answer?: string,
  actorId?: Id<"players">,
) {
  const paeckli = await ctx.db.get("paeckli", encounter.paeckliId);
  await ctx.db.patch("encounters", encounter._id, {
    result: success ? "success" : "fail",
    answer: success ? answer : undefined,
  });
  await finish(ctx, encounter, "COMPLETED");

  if (success) {
    const v = encounter.value;
    await addPoints(
      ctx,
      [
        { playerId: encounter.challengerId, delta: v },
        { playerId: encounter.targetId, delta: v },
        { familyId: encounter.challengerFamilyId, delta: v },
        { familyId: encounter.targetFamilyId, delta: v },
      ],
      "encounter",
      encounter._id,
    );
  }
  const names = await feedNames(ctx, encounter);
  const template = success
    ? (paeckli?.feedSuccess ?? DEFAULT_TEMPLATES.feedSuccess)
    : (paeckli?.feedFail ?? DEFAULT_TEMPLATES.feedFail);
  await addFeed(ctx, {
    type: success ? "green_success" : "green_fail",
    text: render(template, {
      ...names,
      value: encounter.value,
      title: paeckli?.title ?? "",
      answer: answer ?? "",
      solution: paeckli?.solution ?? "",
    }),
    familyIds: [encounter.challengerFamilyId, encounter.targetFamilyId],
    playerIds: [encounter.challengerId, encounter.targetId],
    actorId,
  });
}

/** Completes a red encounter: winner +s, winner's family +s, loser's family −s, feed event. */
async function completeRed(
  ctx: MutationCtx,
  encounter: Doc<"encounters">,
  loserId: Id<"players">,
  actorId?: Id<"players">,
  answer?: string,
) {
  const paeckli = await ctx.db.get("paeckli", encounter.paeckliId);
  const loserIsChallenger = encounter.challengerId === loserId;
  const winnerId = loserIsChallenger ? encounter.targetId : encounter.challengerId;
  const winnerFamilyId = loserIsChallenger ? encounter.targetFamilyId : encounter.challengerFamilyId;
  const loserFamilyId = loserIsChallenger ? encounter.challengerFamilyId : encounter.targetFamilyId;

  await ctx.db.patch("encounters", encounter._id, { result: "win", winnerId, loserId, answer });
  await finish(ctx, encounter, "COMPLETED");

  const s = encounter.value;
  await addPoints(
    ctx,
    [
      { playerId: winnerId, delta: s },
      { familyId: winnerFamilyId, delta: s },
      { familyId: loserFamilyId, delta: -s },
    ],
    "encounter",
    encounter._id,
  );

  const [winner, loser, winnerFamily, loserFamily] = await Promise.all([
    ctx.db.get("players", winnerId),
    ctx.db.get("players", loserId),
    ctx.db.get("families", winnerFamilyId),
    ctx.db.get("families", loserFamilyId),
  ]);
  const names = await feedNames(ctx, encounter);
  await addFeed(ctx, {
    type: "red_win",
    text: render(paeckli?.feedWin ?? DEFAULT_TEMPLATES.feedWin, {
      ...names,
      value: s,
      title: paeckli?.title ?? "",
      winner: winner?.name ?? "?",
      loser: loser?.name ?? "?",
      winnerFamily: winnerFamily?.name ?? "?",
      loserFamily: loserFamily?.name ?? "?",
      answer: answer ?? "",
      solution: paeckli?.solution ?? "",
    }),
    familyIds: [encounter.challengerFamilyId, encounter.targetFamilyId],
    playerIds: [encounter.challengerId, encounter.targetId],
    actorId,
  });
}

/** Green: Geschafft / Nicht geschafft. The first tap wins (§5.6). */
export const greenResult = mutation({
  args: {
    sessionToken: v.string(),
    encounterId: v.id("encounters"),
    success: v.boolean(),
    answer: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const loaded = await loadActive(ctx, args.sessionToken, args.encounterId);
    if ("error" in loaded) return loaded.error;
    const { encounter, me } = loaded;
    if (encounter.color !== "green") return fail("wrong_color");
    const paeckli = await ctx.db.get("paeckli", encounter.paeckliId);
    if (!paeckli) return fail("not_found");

    const answer = args.answer?.trim().slice(0, ANSWER_MAX_LENGTH) || undefined;
    if (args.success && paeckli.requiresAnswer && !answer) return fail("answer_required");
    await completeGreen(ctx, encounter, args.success, answer, me._id);
    return OK;
  },
});

/** Red: the caller is the loser, the other player wins the stake (§5.6, §5.8). */
export const iLost = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters"), answer: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const loaded = await loadActive(ctx, args.sessionToken, args.encounterId);
    if ("error" in loaded) return loaded.error;
    const { encounter, me } = loaded;
    if (encounter.color !== "red") return fail("wrong_color");
    const paeckli = await ctx.db.get("paeckli", encounter.paeckliId);
    const answer = args.answer?.trim().slice(0, ANSWER_MAX_LENGTH) || undefined;
    if (paeckli?.requiresAnswer && !answer) return fail("answer_required");
    await completeRed(ctx, encounter, me._id, me._id, answer);
    return OK;
  },
});

/** Green: abort at once. Red: both players must vote (§5.6). Aborted encounters don't count. */
export const abort = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadActive(ctx, args.sessionToken, args.encounterId);
    if ("error" in loaded) return loaded.error;
    const { encounter, me } = loaded;
    if (encounter.color === "green") {
      await finish(ctx, encounter, "ABORTED");
      return { ok: true as const, aborted: true };
    }
    const votes = encounter.abortVotes.includes(me._id) ? encounter.abortVotes : [...encounter.abortVotes, me._id];
    const both = votes.includes(encounter.challengerId) && votes.includes(encounter.targetId);
    await ctx.db.patch("encounters", encounter._id, { abortVotes: votes });
    if (both) await finish(ctx, { ...encounter, abortVotes: votes }, "ABORTED");
    return { ok: true as const, aborted: both };
  },
});

/** Red: withdraw an abort vote ("Doch weiterspielen"). */
export const withdrawAbort = mutation({
  args: { sessionToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    const loaded = await loadActive(ctx, args.sessionToken, args.encounterId);
    if ("error" in loaded) return loaded.error;
    const { encounter, me } = loaded;
    if (!encounter.abortVotes.includes(me._id)) return fail("already_done");
    await ctx.db.patch("encounters", encounter._id, { abortVotes: encounter.abortVotes.filter((id) => id !== me._id) });
    return OK;
  },
});

// ---------------------------------------------------------------------------
// FR-51 Admin: list, resolve, void

/** Newest encounters first, with names and the Päckli title. The client flags ACTIVE > 30 min. */
export const adminList = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const encounters = await ctx.db.query("encounters").order("desc").take(400);
    const names = new Map<Id<"players">, string>();
    const nameOf = async (id: Id<"players">) => {
      if (!names.has(id)) names.set(id, (await ctx.db.get("players", id))?.name ?? "?");
      return names.get(id)!;
    };
    const rows = [];
    for (const e of encounters) {
      const paeckli = await ctx.db.get("paeckli", e.paeckliId);
      rows.push({
        encounterId: e._id,
        createdAt: e._creationTime,
        acceptedAt: e.acceptedAt ?? null,
        endedAt: e.endedAt ?? null,
        challengerName: await nameOf(e.challengerId),
        targetName: await nameOf(e.targetId),
        title: paeckli?.title ?? "?",
        color: e.color,
        value: e.value,
        state: e.state,
        result: e.result ?? null,
        winnerName: e.winnerId ? await nameOf(e.winnerId) : null,
        answer: e.answer ?? null,
        voided: e.voided,
      });
    }
    return rows;
  },
});

/** Resolve an open encounter: set the result like the players would, or abort it. */
export const adminResolve = mutation({
  args: {
    adminToken: v.string(),
    encounterId: v.id("encounters"),
    outcome: v.union(
      v.literal("success"),
      v.literal("fail"),
      v.literal("challenger_won"),
      v.literal("target_won"),
      v.literal("abort"),
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const encounter = await ctx.db.get("encounters", args.encounterId);
    if (!encounter) return fail("not_found");
    if (args.outcome === "abort") {
      if (encounter.state !== "PENDING" && encounter.state !== "ACTIVE") return fail("already_done");
      await finish(ctx, encounter, "ABORTED");
      return OK;
    }
    if (encounter.state !== "ACTIVE") return fail("already_done");
    const isGreenOutcome = args.outcome === "success" || args.outcome === "fail";
    if (isGreenOutcome !== (encounter.color === "green")) return fail("wrong_color");
    if (isGreenOutcome) await completeGreen(ctx, encounter, args.outcome === "success");
    else await completeRed(ctx, encounter, args.outcome === "challenger_won" ? encounter.targetId : encounter.challengerId);
    return OK;
  },
});

/**
 * Void a COMPLETED encounter: reverses its ledger entries (reason "void") and
 * stops it counting for the round rule. Its feed line stays; hide it if needed.
 */
export const adminVoid = mutation({
  args: { adminToken: v.string(), encounterId: v.id("encounters") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const encounter = await ctx.db.get("encounters", args.encounterId);
    if (!encounter || encounter.state !== "COMPLETED") return fail("not_found");
    if (encounter.voided) return fail("already_done");
    const entries = await ctx.db
      .query("ledger")
      .withIndex("by_ref", (q) => q.eq("refId", encounter._id))
      .take(20);
    const reversal = entries
      .filter((l) => l.reason === "encounter")
      .map((l) => (l.playerId ? { playerId: l.playerId, delta: -l.delta } : { familyId: l.familyId!, delta: -l.delta }));
    await ctx.db.patch("encounters", encounter._id, { voided: true });
    if (reversal.length > 0) await addPoints(ctx, reversal, "void", encounter._id);
    return OK;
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
        playerId,
        name: other?.name ?? "?",
        photoUrl: await photoUrlOf(ctx, other),
        ageGroup: other?.ageGroup ?? null,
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
        const summary = {
          color: p.color,
          topic: p.topic,
          value: e.value,
          location: p.location ?? null,
          material: p.material ?? null,
        };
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
                  goal: p.goal ?? null,
                  requiresAnswer: p.requiresAnswer,
                  answerPrompt: p.answerPrompt ?? null,
                  // Only here, once accepted: offers, requests and the TV never carry it.
                  photoUrl: p.photoId ? await ctx.storage.getUrl(p.photoId) : null,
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
        color: latest.color,
        value: latest.value,
        result: latest.result ?? null,
        iWon: latest.winnerId === me._id,
        // Only once the result is in (never before), behind "Lösung zeigen".
        solution: latest.state === "COMPLETED" ? ((await ctx.db.get("paeckli", latest.paeckliId))?.solution ?? null) : null,
        otherName: (await describeOther(role === "challenger" ? latest.targetId : latest.challengerId)).name,
      };
    }

    return { open, lastEnded };
  },
});
