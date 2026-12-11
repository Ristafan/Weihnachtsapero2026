import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getPlayerBySession, requirePlayer } from "./lib/auth";
import { drawOffer, eligibilityFor, paeckliSummary, seenPaeckli } from "./lib/draw";
import { photoUrlOf } from "./lib/photos";
import { ensureGame, getGame, listFamilies } from "./lib/game";
import {
  activeMembersOf,
  blockedByGeneration,
  checkChallenge,
  eligibleByRound,
  encountersOf,
  generationRule,
  isBusy,
  playedCounts,
  roundInfo,
} from "./lib/rules";

/** grey: round rule (FR-31); generation: generation rule (FR-58). */
type MemberState = "available" | "grey" | "generation" | "busy";

/**
 * FR-22/23/24: other families with their round number and members.
 * Never returns points (FR-38). `canChallenge` is display-only; every rule is
 * re-checked in `createOffer` and `encounters.request`.
 */
export const list = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await getPlayerBySession(ctx, args.sessionToken);
    if (!me) return null;
    const phase = (await getGame(ctx))?.phase ?? "LOBBY";
    const encounters = await encountersOf(ctx, me._id);
    const played = playedCounts(encounters, me._id);
    const generation = await generationRule(ctx, me, encounters);

    const families = [];
    for (const family of await listFamilies(ctx)) {
      if (family._id === me.familyId) continue; // FR-24
      const members = (await activeMembersOf(ctx, family._id)).sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
      const round = roundInfo(played, members);
      families.push({
        familyId: family._id,
        name: family.name,
        colorKey: family.colorKey,
        round: round.round,
        members: await Promise.all(members.map(async (m) => ({
          playerId: m._id,
          name: m.name,
          photoUrl: await photoUrlOf(ctx, m),
          ageGroup: m.ageGroup,
          state: (isBusy(m)
            ? "busy"
            : !eligibleByRound(played, round, m._id)
              ? "grey"
              : blockedByGeneration(generation, m)
                ? "generation"
                : "available") as MemberState,
        }))),
      });
    }

    return {
      phase,
      canChallenge: phase === "RUNNING" && me.status === "active" && !isBusy(me),
      /** FR-58: set while the rule applies, for the hint above the list. */
      generationHint: generation?.enforced ? { lastOpponentName: generation.lastOpponentName } : null,
      families,
    };
  },
});

/**
 * FR-25/26/27: draw 3 Päckli for a challenge attempt and store the offer.
 * The client receives only color, topic, value and location.
 */
export const createOffer = mutation({
  args: { sessionToken: v.string(), targetId: v.id("players") },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    const game = await ensureGame(ctx);
    const check = await checkChallenge(ctx, game, me, args.targetId);
    if (!check.ok) return { ok: false as const, reason: check.reason };

    const pairEncounters = [...(await encountersOf(ctx, me._id)), ...(await encountersOf(ctx, args.targetId))];
    const seen = seenPaeckli(pairEncounters);
    const eligibility = await eligibilityFor(ctx, pairEncounters, me._id, args.targetId);
    const paeckli = await drawOffer(ctx, check.duelAllowed, seen, eligibility);
    if (paeckli.length === 0) return { ok: false as const, reason: "no_paeckli" as const };

    const offerId = await ctx.db.insert("offers", {
      challengerId: me._id,
      targetId: args.targetId,
      paeckliIds: paeckli.map((p) => p._id),
      duelAllowed: check.duelAllowed,
      consumed: false,
    });
    return { ok: true as const, offerId, paeckli: paeckli.map(paeckliSummary) };
  },
});
