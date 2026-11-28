import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { pickOne } from "../convex/lib/draw";
import { setup } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Running game with Päckli and players: A1 in Blau (slot 0), B1–B3 in Gelb (slot 1), C1 in Pink (slot 2). */
async function running() {
  const s = await setup(0);
  await s.seedPaeckli(9, 3);
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  const b2 = await s.addTo(1, "B2");
  const b3 = await s.addTo(1, "B3");
  const c1 = await s.addTo(2, "C1");
  await s.setPhase("RUNNING");
  return { ...s, a1, b1, b2, b3, c1 };
}

type Who = { id: Id<"players">; token: string };

async function offerAndRequest(s: Awaited<ReturnType<typeof running>>, from: Who, to: Who, color: "green" | "red" = "green") {
  const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: from.token, targetId: to.id });
  if (!offer.ok) throw new Error(`offer failed: ${offer.reason}`);
  const pick = offer.paeckli.find((p) => p.color === color);
  if (!pick) throw new Error(`no ${color} in offer`);
  const req = await s.t.mutation(api.encounters.request, {
    sessionToken: from.token,
    offerId: offer.offerId,
    paeckliId: pick.paeckliId,
  });
  if (!req.ok) throw new Error(`request failed: ${req.reason}`);
  return req.encounterId;
}

const colors = (offer: { ok: boolean; paeckli?: { color: string }[] }) =>
  (offer.paeckli ?? []).map((p) => p.color).sort();

describe("offers and duel permission (FR-25/26, acceptance 2, 3, 5)", () => {
  test("acceptance 2: right after the start only green Päckli are offered", async () => {
    const s = await running();
    const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    expect(colors(offer)).toEqual(["green", "green", "green"]);
  });

  test("offers show only color, topic, value and location", async () => {
    const s = await running();
    const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    if (!offer.ok) throw new Error();
    for (const p of offer.paeckli) expect(Object.keys(p).sort()).toEqual(["color", "location", "paeckliId", "topic", "value"]);
    expect(new Set(offer.paeckli.map((p) => p.topic)).size).toBe(3); // FR-27: distinct topics where possible
  });

  test("acceptance 3: duel only if both are unlocked and target points ≥ challenger points", async () => {
    const s = await running();
    await s.setFamily(s.a1.familyId, { duelUnlocked: true, points: 5 });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true, points: 3 });

    // A (5) → B (3): target has fewer points → no duel.
    const aToB = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    expect(colors(aToB)).toEqual(["green", "green", "green"]);
    // B (3) → A (5): allowed → 1 red + 2 green.
    const bToA = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.b1.token, targetId: s.a1.id });
    expect(colors(bToA)).toEqual(["green", "green", "red"]);
    // Pink is still locked → no duel against it.
    const aToC = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.c1.id });
    expect(colors(aToC)).toEqual(["green", "green", "green"]);
  });

  test("acceptance 5: a tie allows duels in both directions", async () => {
    const s = await running();
    await s.setFamily(s.a1.familyId, { duelUnlocked: true, points: 4 });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true, points: 4 });
    for (const [from, to] of [[s.a1, s.b1], [s.b1, s.a1]]) {
      const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: from.token, targetId: to.id });
      expect(colors(offer)).toEqual(["green", "green", "red"]);
    }
  });

  test("a red pick is refused if the duel is no longer allowed when sending (§6.3)", async () => {
    const s = await running();
    await s.setFamily(s.a1.familyId, { duelUnlocked: true, points: 2 });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true, points: 2 });
    const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    if (!offer.ok) throw new Error();
    await s.setFamily(s.a1.familyId, { points: 9 }); // A overtakes B meanwhile
    const red = offer.paeckli.find((p) => p.color === "red")!;
    expect(
      await s.t.mutation(api.encounters.request, { sessionToken: s.a1.token, offerId: offer.offerId, paeckliId: red.paeckliId }),
    ).toEqual({ ok: false, reason: "duel_not_allowed" });
    const green = offer.paeckli.find((p) => p.color === "green")!;
    const ok = await s.t.mutation(api.encounters.request, { sessionToken: s.a1.token, offerId: offer.offerId, paeckliId: green.paeckliId });
    expect(ok.ok).toBe(true);
  });

  test("no offers outside RUNNING, none within the own family, none without Päckli", async () => {
    const s = await running();
    await s.setPhase("COUNTDOWN");
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id })).toEqual({
      ok: false,
      reason: "not_running",
    });
    await s.setPhase("RUNNING");
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.b1.token, targetId: s.b2.id })).toEqual({
      ok: false,
      reason: "same_family",
    });
    await s.t.run(async (ctx) => {
      for (const p of await ctx.db.query("paeckli").collect()) await ctx.db.patch("paeckli", p._id, { enabled: false });
    });
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id })).toEqual({
      ok: false,
      reason: "no_paeckli",
    });
  });
});

describe("pickOne (FR-27, pure)", () => {
  const p = (id: string, topic: string) => ({ _id: id, topic }) as unknown as Doc<"paeckli">;

  test("prefers Päckli neither player had, then new topics", () => {
    const seen = new Set(["p1" as Id<"paeckli">]);
    const pool = [p("p1", "Quiz"), p("p2", "Quiz"), p("p3", "Debatte")];
    expect(pickOne(pool, seen, [p("x", "Quiz")])?._id).toBe("p3"); // unseen + new topic
    expect(pickOne(pool, seen, [p("x", "Debatte")])?._id).toBe("p2"); // unseen beats new topic
  });

  test("returns null when the pool is exhausted", () => {
    const a = p("a", "Quiz");
    expect(pickOne([a], new Set(), [a])).toBeNull();
  });
});

describe("round rule (FR-31/32, acceptance 6)", () => {
  test("play everyone in F once → Runde 2; a late arrival has to be played first", async () => {
    const s = await running();
    const listFor = async () => {
      const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
      return list!.families.find((f) => f.familyId === s.b1.familyId)!;
    };
    expect((await listFor()).round).toBe(1);

    await s.completed(s.a1, s.b1);
    let gelb = await listFor();
    expect(gelb.members.map((m) => [m.name, m.state])).toEqual([
      ["B1", "grey"],
      ["B2", "available"],
      ["B3", "available"],
    ]);
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id })).toEqual({
      ok: false,
      reason: "round_rule",
    });

    // Played in the other direction counts too.
    await s.completed(s.b2, s.a1);
    await s.completed(s.a1, s.b3);
    gelb = await listFor();
    expect(gelb.round).toBe(2);
    expect(gelb.members.every((m) => m.state === "available")).toBe(true);

    // Late arrival in Gelb: only they are available now.
    await s.addTo(1, "B4");
    gelb = await listFor();
    expect(gelb.round).toBe(1);
    expect(gelb.members.filter((m) => m.state === "available").map((m) => m.name)).toEqual(["B4"]);
  });

  test("gone players are excluded from the minimum", async () => {
    const s = await running();
    await s.completed(s.a1, s.b1);
    await s.completed(s.a1, s.b2);
    await s.t.run((ctx) => ctx.db.patch("players", s.b3.id, { status: "gone" }));
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    const gelb = list!.families.find((f) => f.familyId === s.b1.familyId)!;
    expect(gelb.round).toBe(2);
    expect(gelb.members.map((m) => m.name)).toEqual(["B1", "B2"]);
  });

  test("the list hides the own family and never contains points (FR-24, FR-38)", async () => {
    const s = await running();
    await s.setFamily(s.b1.familyId, { points: 1234 });
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    expect(list!.families.map((f) => f.familyId)).not.toContain(s.a1.familyId);
    expect(JSON.stringify(list)).not.toMatch(/points|1234/);
  });
});

describe("request lifecycle (FR-28/29/30, acceptance 7, 9)", () => {
  test("acceptance 7: a busy player can't be challenged and shows as busy", async () => {
    const s = await running();
    await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.c1.token, targetId: s.b1.id })).toEqual({
      ok: false,
      reason: "target_busy",
    });
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.c1.id })).toEqual({
      ok: false,
      reason: "self_busy",
    });
    const list = await s.t.query(api.challenge.list, { sessionToken: s.c1.token });
    const b1 = list!.families.flatMap((f) => f.members).find((m) => m.name === "B1")!;
    expect(b1.state).toBe("busy");
    expect((await s.t.query(api.challenge.list, { sessionToken: s.a1.token }))!.canChallenge).toBe(false);
  });

  test("acceptance 7: requests expire after 120 s; expired/declined/cancelled don't count", async () => {
    vi.useFakeTimers();
    const s = await running();

    const e1 = await offerAndRequest(s, s.a1, s.b1);
    const pending = await s.t.query(api.encounters.mine, { sessionToken: s.b1.token });
    expect(pending!.open).toMatchObject({ state: "PENDING", role: "target", other: { name: "A1" } });

    vi.advanceTimersByTime(119_000);
    await s.t.finishInProgressScheduledFunctions();
    expect((await s.t.query(api.encounters.mine, { sessionToken: s.b1.token }))!.open?.state).toBe("PENDING");
    vi.advanceTimersByTime(2_000);
    await s.t.finishInProgressScheduledFunctions();
    const after = await s.t.query(api.encounters.mine, { sessionToken: s.a1.token });
    expect(after!.open).toBeNull();
    expect(after!.lastEnded).toMatchObject({ encounterId: e1, state: "EXPIRED" });
    // Late accept after expiry is refused cleanly.
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: e1 })).toEqual({
      ok: false,
      reason: "already_done",
    });

    const e2 = await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.decline, { sessionToken: s.b1.token, encounterId: e2 })).toEqual({ ok: true });
    const e3 = await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.cancel, { sessionToken: s.a1.token, encounterId: e3 })).toEqual({ ok: true });

    // None of them counts: B1 is still in round 1 and available.
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    const gelb = list!.families.find((f) => f.familyId === s.b1.familyId)!;
    expect(gelb.round).toBe(1);
    expect(gelb.members.every((m) => m.state === "available")).toBe(true);
  });

  test("accept → ACTIVE on both phones with the unwrapped Päckli; double tap is ignored", async () => {
    const s = await running();
    const e = await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: e })).toEqual({ ok: true });
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: e })).toEqual({
      ok: false,
      reason: "already_done",
    });
    for (const who of [s.a1, s.b1]) {
      const mine = await s.t.query(api.encounters.mine, { sessionToken: who.token });
      expect(mine!.open).toMatchObject({ state: "ACTIVE", paeckli: { instructions: expect.any(String) } });
    }
    const used = await s.t.run(async (ctx) => (await ctx.db.get("encounters", e))!.paeckliId);
    expect((await s.t.run((ctx) => ctx.db.get("paeckli", used)))!.useCount).toBe(1);
    // Busy while ACTIVE too.
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.c1.token, targetId: s.a1.id })).toMatchObject({
      reason: "target_busy",
    });
  });

  test("pending requests never reveal the Päckli content", async () => {
    const s = await running();
    await offerAndRequest(s, s.a1, s.b1);
    const mine = await s.t.query(api.encounters.mine, { sessionToken: s.b1.token });
    expect(JSON.stringify(mine)).not.toMatch(/instructions|title|Anleitung/);
  });

  test("acceptance 9: dead-phone accept on the challenger's phone", async () => {
    const s = await running();
    const e = await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.acceptOnBehalf, { sessionToken: s.a1.token, encounterId: e })).toEqual({ ok: true });
    expect((await s.t.query(api.encounters.mine, { sessionToken: s.b1.token }))!.open?.state).toBe("ACTIVE");
  });

  test("roles are enforced: only the target accepts/declines, only the challenger cancels", async () => {
    const s = await running();
    const e = await offerAndRequest(s, s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.a1.token, encounterId: e })).toEqual({ ok: false, reason: "not_yours" });
    expect(await s.t.mutation(api.encounters.decline, { sessionToken: s.c1.token, encounterId: e })).toEqual({ ok: false, reason: "not_yours" });
    expect(await s.t.mutation(api.encounters.cancel, { sessionToken: s.b1.token, encounterId: e })).toEqual({ ok: false, reason: "not_yours" });
    expect(await s.t.mutation(api.encounters.acceptOnBehalf, { sessionToken: s.b1.token, encounterId: e })).toEqual({
      ok: false,
      reason: "not_yours",
    });
  });

  test("an offer can only be used once and only by its owner", async () => {
    const s = await running();
    const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    if (!offer.ok) throw new Error();
    const pick = { offerId: offer.offerId, paeckliId: offer.paeckli[0].paeckliId };
    expect(await s.t.mutation(api.encounters.request, { sessionToken: s.c1.token, ...pick })).toEqual({ ok: false, reason: "offer_unknown" });
    const first = await s.t.mutation(api.encounters.request, { sessionToken: s.a1.token, ...pick });
    expect(first.ok).toBe(true);
    if (first.ok) await s.t.mutation(api.encounters.cancel, { sessionToken: s.a1.token, encounterId: first.encounterId });
    expect(await s.t.mutation(api.encounters.request, { sessionToken: s.a1.token, ...pick })).toEqual({ ok: false, reason: "already_done" });
  });

  test("two challengers racing for the same target: only one request wins", async () => {
    const s = await running();
    const offerA = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    const offerC = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.c1.token, targetId: s.b1.id });
    if (!offerA.ok || !offerC.ok) throw new Error();
    const results = await Promise.all([
      s.t.mutation(api.encounters.request, { sessionToken: s.a1.token, offerId: offerA.offerId, paeckliId: offerA.paeckli[0].paeckliId }),
      s.t.mutation(api.encounters.request, { sessionToken: s.c1.token, offerId: offerC.offerId, paeckliId: offerC.paeckli[0].paeckliId }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: "target_busy" });
  });

  test("accepting a pending request is still possible during COUNTDOWN, not after FINISHED", async () => {
    const s = await running();
    const e1 = await offerAndRequest(s, s.a1, s.b1);
    await s.setPhase("COUNTDOWN");
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: e1 })).toEqual({ ok: true });

    await s.setPhase("RUNNING");
    const e2 = await offerAndRequest(s, s.c1, s.b2);
    await s.setPhase("FINISHED");
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.b2.token, encounterId: e2 })).toEqual({
      ok: false,
      reason: "game_finished",
    });
  });
});
