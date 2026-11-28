import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getPlayerBySession, requirePlayer } from "./lib/auth";
import { drawOffer, paeckliSummary, seenPaeckli } from "./lib/draw";
import { photoUrlOf } from "./lib/photos";
import { ensureGame, getGame, listFamilies } from "./lib/game";
import {
  activeMembersOf,
  checkChallenge,
  eligibleByRound,
  encountersOf,
  isBusy,
  playedCounts,
  roundInfo,
} from "./lib/rules";

type MemberState = "available" | "grey" | "busy";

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
    const played = playedCounts(await encountersOf(ctx, me._id), me._id);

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
          state: (isBusy(m) ? "busy" : eligibleByRound(played, round, m._id) ? "available" : "grey") as MemberState,
        }))),
      });
    }

    return {
      phase,
      canChallenge: phase === "RUNNING" && me.status === "active" && !isBusy(me),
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

    const seen = seenPaeckli([...(await encountersOf(ctx, me._id)), ...(await encountersOf(ctx, args.targetId))]);
    const paeckli = await drawOffer(ctx, check.duelAllowed, seen);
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
