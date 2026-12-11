/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";

export const modules = import.meta.glob("../convex/**/*.ts");

export const ADMIN_PASSWORD = "test-password";

export type AgeGroup = "u30" | "30-49" | "50plus";

/** Fresh in-memory backend with an admin session and `cardCount` printed cards. */
export async function setup(cardCount = 35) {
  vi.stubEnv("ADMIN_PASSWORD", ADMIN_PASSWORD);
  const t = convexTest(schema, modules);
  const login = await t.mutation(api.admin.login, { password: ADMIN_PASSWORD });
  if (!login.ok) throw new Error("admin login failed in test setup");
  const adminToken = login.adminToken;
  if (cardCount > 0) await t.mutation(api.cards.generate, { adminToken, count: cardCount });
  const printed = await t.query(api.cards.listForPrint, { adminToken });
  const cardTokens = printed.cards.map((c) => c.token);

  let next = 0;
  const register = async (name: string, ageGroup: AgeGroup) => {
    const result = await t.mutation(api.players.register, {
      cardToken: cardTokens[next++],
      name,
      ageGroup,
      privacyAccepted: true,
    });
    if (!result.ok) throw new Error(`register ${name} failed: ${result.reason}`);
    return result;
  };

  const players = () => t.run((ctx) => ctx.db.query("players").collect());
  const families = () => t.run((ctx) => ctx.db.query("families").withIndex("by_slot").collect());

  /** Admin-adds a player to the family in `slot` and logs them in. */
  const addTo = async (slot: number, name: string, ageGroup: AgeGroup = "30-49") => {
    const family = (await families())[slot];
    const added = await t.mutation(api.admin.addPlayer, { adminToken, name, ageGroup, familyId: family._id });
    if (!added.ok) throw new Error(`addPlayer ${name} failed: ${added.reason}`);
    const restored = await t.mutation(api.cards.restore, { cardToken: added.cardToken });
    if (!restored.ok) throw new Error(`restore ${name} failed`);
    const player = (await players()).find((p) => p.name === name)!;
    return { id: player._id, familyId: family._id, token: restored.sessionToken, name };
  };

  const setPhase = (phase: Doc<"game">["phase"]) =>
    t.run(async (ctx) => {
      const game = (await ctx.db.query("game").first())!;
      await ctx.db.patch("game", game._id, { phase });
    });

  /** Inserts `green` green and `red` red Päckli; topics cycle through 3 values. */
  const seedPaeckli = (green: number, red: number) =>
    t.run(async (ctx) => {
      const topics = ["Debatte", "Quiz", "Geschick"];
      let n = 0;
      for (const [color, count] of [["green", green], ["red", red]] as const) {
        for (let i = 0; i < count; i++, n++) {
          await ctx.db.insert("paeckli", {
            key: `${color}-${i}`,
            color,
            topic: topics[n % topics.length],
            value: 1 + (i % 3),
            title: `${color} ${i}`,
            instructions: `Anleitung ${color} ${i}`,
            requiresAnswer: false,
            enabled: true,
            useCount: 0,
          });
        }
      }
    });

  const setFamily = (familyId: Id<"families">, fields: Partial<Pick<Doc<"families">, "points" | "duelUnlocked">>) =>
    t.run((ctx) => ctx.db.patch("families", familyId, fields));

  /** Records a COMPLETED encounter directly (results arrive with day 3). */
  const completed = (a: { id: Id<"players">; familyId: Id<"families"> }, b: { id: Id<"players">; familyId: Id<"families"> }) =>
    t.run(async (ctx) => {
      const paeckli = (await ctx.db.query("paeckli").first())!;
      await ctx.db.insert("encounters", {
        challengerId: a.id,
        targetId: b.id,
        challengerFamilyId: a.familyId,
        targetFamilyId: b.familyId,
        offeredPaeckliIds: [paeckli._id],
        paeckliId: paeckli._id,
        color: "green",
        value: 1,
        state: "COMPLETED",
        result: "success",
        sentBack: false,
        abortVotes: [],
        acceptedAt: 1,
        endedAt: 2,
        voided: false,
      });
    });

  type Who = { id: Id<"players">; token: string };

  /** createOffer + request with a Päckli of `color` from the offer. */
  const requestFrom = async (from: Who, to: Who, color: "green" | "red" = "green") => {
    const offer = await t.mutation(api.challenge.createOffer, { sessionToken: from.token, targetId: to.id });
    if (!offer.ok) throw new Error(`offer failed: ${offer.reason}`);
    const pick = offer.paeckli.find((p) => p.color === color);
    if (!pick) throw new Error(`no ${color} in offer`);
    const req = await t.mutation(api.encounters.request, {
      sessionToken: from.token,
      offerId: offer.offerId,
      paeckliId: pick.paeckliId,
    });
    if (!req.ok) throw new Error(`request failed: ${req.reason}`);
    return req.encounterId;
  };

  /** requestFrom + accept by the target → ACTIVE. */
  const play = async (from: Who, to: Who, color: "green" | "red" = "green") => {
    const encounterId = await requestFrom(from, to, color);
    const accepted = await t.mutation(api.encounters.accept, { sessionToken: to.token, encounterId });
    if (!accepted.ok) throw new Error(`accept failed: ${accepted.reason}`);
    return encounterId;
  };

  const encounter = (id: Id<"encounters">) => t.run(async (ctx) => (await ctx.db.get("encounters", id))!);
  const player = (id: Id<"players">) => t.run(async (ctx) => (await ctx.db.get("players", id))!);
  const family = (id: Id<"families">) => t.run(async (ctx) => (await ctx.db.get("families", id))!);
  const game = () => t.run(async (ctx) => (await ctx.db.query("game").first())!);
  const feed = () => t.run((ctx) => ctx.db.query("feed").collect());

  return {
    t, adminToken, cardTokens, register, players, families, addTo, setPhase, seedPaeckli, setFamily, completed,
    requestFrom, play, encounter, player, family, game, feed,
  };
}
