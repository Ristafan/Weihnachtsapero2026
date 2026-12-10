import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { setup } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/**
 * Running game: A (u30) in Blau; Gelb has Y1, Y2 (u30) and O1 (50plus);
 * Pink has O2 (50plus).
 */
async function running() {
  const s = await setup(0);
  await s.seedPaeckli(12, 3);
  const a = await s.addTo(0, "A", "u30");
  const y1 = await s.addTo(1, "Y1", "u30");
  const y2 = await s.addTo(1, "Y2", "u30");
  const o1 = await s.addTo(1, "O1", "50plus");
  const o2 = await s.addTo(2, "O2", "50plus");
  await s.setPhase("RUNNING");

  const states = async () => {
    const list = (await s.t.query(api.challenge.list, { sessionToken: a.token }))!;
    return {
      hint: list.generationHint,
      members: Object.fromEntries(list.families.flatMap((f) => f.members.map((m) => [m.name, m.state]))),
    };
  };
  const offer = (targetId: typeof a.id) => s.t.mutation(api.challenge.createOffer, { sessionToken: a.token, targetId });

  /** A plays `to` through the real mutations and both agree on "Geschafft". */
  const playGreen = async (to: typeof a) => {
    const encounterId = await s.play(a, to);
    const done = await s.t.mutation(api.encounters.greenResult, { sessionToken: a.token, encounterId, success: true });
    expect(done?.ok).toBe(true);
    return encounterId;
  };

  return { ...s, a, y1, y2, o1, o2, states, offer, playGreen };
}

describe("generation rule (FR-58)", () => {
  test("no completed encounter yet → no restriction", async () => {
    const s = await running();
    const { hint, members } = await s.states();
    expect(hint).toBeNull();
    expect(members).toEqual({ Y1: "available", Y2: "available", O1: "available", O2: "available" });
  });

  test("after playing someone u30, the next opponent must be from another generation", async () => {
    const s = await running();
    await s.playGreen(s.y1);

    const { hint, members } = await s.states();
    expect(hint).toEqual({ lastOpponentName: "Y1" });
    expect(members).toEqual({ Y1: "grey", Y2: "generation", O1: "available", O2: "available" });
    expect(await s.offer(s.y2.id)).toEqual({ ok: false, reason: "generation_rule" });
    expect((await s.offer(s.o1.id)).ok).toBe(true);
  });

  test("the rule follows the last opponent: after 50plus, u30 is next", async () => {
    const s = await running();
    await s.playGreen(s.y1);
    await s.playGreen(s.o2);

    const { hint, members } = await s.states();
    expect(hint).toEqual({ lastOpponentName: "O2" });
    expect(members).toMatchObject({ Y2: "available", O1: "generation" });
    expect(await s.offer(s.o1.id)).toEqual({ ok: false, reason: "generation_rule" });
  });

  test("not forced when nobody of another generation is available", async () => {
    const s = await running();
    await s.playGreen(s.y1);
    // Both 50plus players are unavailable: one gone, one busy.
    await s.t.run((ctx) => ctx.db.patch("players", s.o1.id, { status: "gone" }));
    await s.requestFrom(s.y1, s.o2); // O2 now busy (PENDING)

    const { hint, members } = await s.states();
    expect(hint).toBeNull();
    expect(members.Y2).toBe("available");
    expect((await s.offer(s.y2.id)).ok).toBe(true);
  });

  test("round rule still applies first; a voided encounter doesn't count", async () => {
    const s = await running();
    const encounterId = await s.playGreen(s.y1);
    await s.t.mutation(api.encounters.adminVoid, { adminToken: s.adminToken, encounterId });

    const { hint, members } = await s.states();
    expect(hint).toBeNull();
    expect(members).toEqual({ Y1: "available", Y2: "available", O1: "available", O2: "available" });
  });

  test("the request is re-checked: an offer made while exempt is refused once the rule applies", async () => {
    const s = await running();
    await s.playGreen(s.y1);
    await s.t.run((ctx) => ctx.db.patch("players", s.o1.id, { status: "gone" }));
    await s.t.run((ctx) => ctx.db.patch("players", s.o2.id, { status: "gone" }));
    const offer = await s.offer(s.y2.id);
    if (!offer.ok) throw new Error(offer.reason);

    // O2 is back: now someone of another generation is available.
    await s.t.run((ctx) => ctx.db.patch("players", s.o2.id, { status: "active" }));
    const req = await s.t.mutation(api.encounters.request, {
      sessionToken: s.a.token,
      offerId: offer.offerId,
      paeckliId: offer.paeckli[0].paeckliId,
    });
    expect(req).toEqual({ ok: false, reason: "generation_rule" });
  });
});
