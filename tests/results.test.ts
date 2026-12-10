import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import sample from "../scripts/paeckli.sample.json";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

type NewPaeckli = Partial<Doc<"paeckli">> & Pick<Doc<"paeckli">, "key" | "color" | "value">;

/** Running game: A1 (Blau), B1 + B2 (Gelb), C1 (Pink), with a custom Päckli pool. */
async function running(pool: NewPaeckli[]) {
  const s = await setup(0);
  await s.t.run(async (ctx) => {
    for (const p of pool) {
      await ctx.db.insert("paeckli", {
        topic: `Thema ${p.key}`,
        title: `Titel ${p.key}`,
        instructions: `Anleitung ${p.key}`,
        requiresAnswer: false,
        enabled: true,
        useCount: 0,
        ...p,
      });
    }
  });
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  const b2 = await s.addTo(1, "B2");
  const c1 = await s.addTo(2, "C1");
  await s.setPhase("RUNNING");
  return { ...s, a1, b1, b2, c1 };
}

const greens = (n: number, value = 2): NewPaeckli[] =>
  Array.from({ length: n }, (_, i) => ({ key: `g${i}`, color: "green" as const, value }));

/** Ledger sums must equal the cached totals (load-test invariant, §12). */
async function expectLedgerMatchesTotals(s: Awaited<ReturnType<typeof running>>) {
  const { ledger, players, families } = await s.t.run(async (ctx) => ({
    ledger: await ctx.db.query("ledger").collect(),
    players: await ctx.db.query("players").collect(),
    families: await ctx.db.query("families").collect(),
  }));
  for (const p of players) {
    expect(ledger.filter((l) => l.playerId === p._id).reduce((sum, l) => sum + l.delta, 0)).toBe(p.points);
  }
  for (const f of families) {
    expect(ledger.filter((l) => l.familyId === f._id).reduce((sum, l) => sum + l.delta, 0)).toBe(f.points);
  }
}

describe("green results (§5.8)", () => {
  test("Geschafft: both players and both families +v; duels unlock (acceptance 3)", async () => {
    const s = await running([...greens(3, 2), { key: "r0", color: "red", value: 1 }]);
    const e = await s.play(s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.greenResult, { sessionToken: s.b1.token, encounterId: e, success: true })).toEqual({
      ok: true,
    });

    expect((await s.player(s.a1.id)).points).toBe(2);
    expect((await s.player(s.b1.id)).points).toBe(2);
    expect((await s.player(s.b2.id)).points).toBe(0);
    const [blau, gelb, pink] = [await s.family(s.a1.familyId), await s.family(s.b1.familyId), await s.family(s.c1.familyId)];
    expect([blau.points, gelb.points, pink.points]).toEqual([2, 2, 0]);
    expect([blau.duelUnlocked, gelb.duelUnlocked, pink.duelUnlocked]).toEqual([true, true, false]);
    expect((await s.encounter(e)).state).toBe("COMPLETED");
    expect((await s.player(s.a1.id)).openEncounterId).toBeUndefined();

    // Now a member of Blau gets a red Päckli against Gelb (tie, 2 = 2) …
    const duel = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b2.id });
    expect(duel.ok && duel.paeckli.some((p) => p.color === "red")).toBe(true);
    // … but not against Pink, which is still locked.
    const noDuel = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.c1.id });
    expect(noDuel.ok && noDuel.paeckli.every((p) => p.color === "green")).toBe(true);
    await expectLedgerMatchesTotals(s);
  });

  test("Nicht geschafft: no points, no unlock, but it counts as played", async () => {
    const s = await running(greens(3));
    const e = await s.play(s.a1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: false });
    expect((await s.family(s.a1.familyId)).duelUnlocked).toBe(false);
    expect((await s.player(s.a1.id)).points).toBe(0);
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    const b1 = list!.families.flatMap((f) => f.members).find((m) => m.name === "B1")!;
    expect(b1.state).toBe("grey");
    const paeckliId = (await s.encounter(e)).paeckliId;
    const title = (await s.t.run((ctx) => ctx.db.get("paeckli", paeckliId)))!.title;
    expect((await s.feed()).at(-1)!.text).toBe(`A1 und B1 sind an «${title}» gescheitert.`);
  });

  test("acceptance 10: double-tapping Geschafft changes points only once", async () => {
    const s = await running(greens(3));
    const e = await s.play(s.a1, s.b1);
    const args = { encounterId: e, success: true };
    const results = await Promise.all([
      s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, ...args }),
      s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, ...args }),
      s.t.mutation(api.encounters.greenResult, { sessionToken: s.b1.token, ...args, success: false }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === "already_done")).toBe(true);
    const points = (await s.player(s.a1.id)).points;
    expect([0, 2]).toContain(points); // whichever tap committed first
    expect((await s.player(s.b1.id)).points).toBe(points);
    await expectLedgerMatchesTotals(s);
  });

  test("requiresAnswer: Geschafft needs an answer (max 60 chars) and it lands in the feed", async () => {
    const s = await running([
      {
        key: "song",
        color: "green",
        value: 3,
        title: "Der schlimmste Weihnachtssong",
        requiresAnswer: true,
        answerPrompt: "Welcher Song?",
        feedSuccess: "{a} ({familyA}) und {b} ({familyB}) sind sich einig: «{answer}». +{value} für beide.",
      },
    ]);
    const e = await s.play(s.a1, s.b1);
    expect(
      await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: true, answer: "   " }),
    ).toEqual({ ok: false, reason: "answer_required" });
    const long = "Last Christmas ".repeat(10);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: true, answer: long });
    const stored = (await s.encounter(e)).answer!;
    expect(stored.length).toBeLessThanOrEqual(60);
    const line = (await s.feed()).find((f) => f.type === "green_success")!;
    expect(line.text).toBe(`A1 (Familie Blau) und B1 (Familie Gelb) sind sich einig: «${stored}». +3 für beide.`);
    expect(line.familyIds.sort()).toEqual([s.a1.familyId, s.b1.familyId].sort());
  });
});

describe("red results (§5.8, acceptance 4)", () => {
  async function duelReady(stake: number) {
    const s = await running([...greens(3), { key: "duel", color: "red", value: stake, title: "Anstarren" }]);
    await s.setFamily(s.a1.familyId, { duelUnlocked: true, points: 0 });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true, points: 0 });
    return s;
  }

  test("stake 3: winner +3 personal and family, loser family −3, loser personal unchanged, can go negative", async () => {
    const s = await duelReady(3);
    const e = await s.play(s.a1, s.b1, "red");
    expect(await s.t.mutation(api.encounters.iLost, { sessionToken: s.a1.token, encounterId: e })).toEqual({ ok: true });

    expect((await s.player(s.b1.id)).points).toBe(3);
    expect((await s.player(s.a1.id)).points).toBe(0);
    expect((await s.family(s.b1.familyId)).points).toBe(3);
    expect((await s.family(s.a1.familyId)).points).toBe(-3);
    expect(await s.encounter(e)).toMatchObject({ state: "COMPLETED", result: "win", winnerId: s.b1.id, loserId: s.a1.id });
    expect((await s.feed()).find((f) => f.type === "red_win")!.text).toBe(
      "B1 (Familie Gelb) besiegt A1 im Duell und klaut Familie Blau 3 Punkte.",
    );
    await expectLedgerMatchesTotals(s);
  });

  test("acceptance 10: both tapping 'Ich habe verloren' at once → exactly one loser", async () => {
    const s = await duelReady(2);
    const e = await s.play(s.a1, s.b1, "red");
    const results = await Promise.all([
      s.t.mutation(api.encounters.iLost, { sessionToken: s.a1.token, encounterId: e }),
      s.t.mutation(api.encounters.iLost, { sessionToken: s.b1.token, encounterId: e }),
      s.t.mutation(api.encounters.iLost, { sessionToken: s.a1.token, encounterId: e }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const total = (await s.player(s.a1.id)).points + (await s.player(s.b1.id)).points;
    expect(total).toBe(2);
    await expectLedgerMatchesTotals(s);
  });

  test("green and red result functions refuse the other color", async () => {
    const s = await duelReady(1);
    const red = await s.play(s.a1, s.b1, "red");
    expect(await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: red, success: true })).toEqual({
      ok: false,
      reason: "wrong_color",
    });
  });
});

describe("abort (§5.6)", () => {
  test("green aborts at once and doesn't count", async () => {
    const s = await running(greens(3));
    const e = await s.play(s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.abort, { sessionToken: s.b1.token, encounterId: e })).toEqual({ ok: true, aborted: true });
    expect((await s.encounter(e)).state).toBe("ABORTED");
    expect((await s.player(s.b1.id)).openEncounterId).toBeUndefined();
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    expect(list!.families.flatMap((f) => f.members).find((m) => m.name === "B1")!.state).toBe("available");
  });

  test("red needs both votes; a vote can be withdrawn", async () => {
    const s = await running([...greens(3), { key: "duel", color: "red", value: 1 }]);
    await s.setFamily(s.a1.familyId, { duelUnlocked: true });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true });
    const e = await s.play(s.a1, s.b1, "red");
    expect(await s.t.mutation(api.encounters.abort, { sessionToken: s.a1.token, encounterId: e })).toEqual({ ok: true, aborted: false });
    expect((await s.t.query(api.encounters.mine, { sessionToken: s.b1.token }))!.open).toMatchObject({ otherVotedAbort: true });
    await s.t.mutation(api.encounters.withdrawAbort, { sessionToken: s.a1.token, encounterId: e });
    expect(await s.t.mutation(api.encounters.abort, { sessionToken: s.b1.token, encounterId: e })).toEqual({ ok: true, aborted: false });
    expect(await s.t.mutation(api.encounters.abort, { sessionToken: s.a1.token, encounterId: e })).toEqual({ ok: true, aborted: true });
    expect((await s.encounter(e)).state).toBe("ABORTED");
  });
});

describe("send back (acceptance 8)", () => {
  test("same color and value, new content, only once; usage moves along", async () => {
    const s = await running([
      { key: "g1", color: "green", value: 2 },
      { key: "g2", color: "green", value: 2 },
      { key: "g3", color: "green", value: 2 },
      { key: "g4", color: "green", value: 2 },
      { key: "g5", color: "green", value: 1 },
    ]);
    const e = await s.play(s.a1, s.b1);
    const before = await s.encounter(e);
    expect(await s.t.mutation(api.encounters.sendBack, { sessionToken: s.b1.token, encounterId: e })).toEqual({ ok: true });
    const after = await s.encounter(e);
    expect(after.paeckliId).not.toBe(before.paeckliId);
    expect(after.sentBack).toBe(true);
    expect(after.value).toBe(2);
    expect(after.color).toBe("green");
    // Prefers a Päckli that wasn't in the original offer.
    expect(before.offeredPaeckliIds).not.toContain(after.paeckliId);
    const [oldP, newP] = await s.t.run(async (ctx) => [
      (await ctx.db.get("paeckli", before.paeckliId))!,
      (await ctx.db.get("paeckli", after.paeckliId))!,
    ]);
    expect([oldP.useCount, newP.useCount]).toEqual([0, 1]);
    // Both phones see the new content.
    const mine = await s.t.query(api.encounters.mine, { sessionToken: s.a1.token });
    expect(mine!.open).toMatchObject({ state: "ACTIVE", sentBack: true, paeckli: { title: newP.title } });

    expect(await s.t.mutation(api.encounters.sendBack, { sessionToken: s.a1.token, encounterId: e })).toEqual({
      ok: false,
      reason: "already_sent_back",
    });
  });

  test("falls back to the nearest value", async () => {
    const s = await running([
      { key: "g1", color: "green", value: 1 },
      { key: "g3", color: "green", value: 3 },
    ]);
    const e = await s.play(s.a1, s.b1);
    const before = await s.encounter(e);
    await s.t.mutation(api.encounters.sendBack, { sessionToken: s.a1.token, encounterId: e });
    const after = await s.encounter(e);
    expect(after.paeckliId).not.toBe(before.paeckliId);
    expect(after.value).toBe(before.value === 1 ? 3 : 1);
  });
});

describe("hat (FR-36, acceptance 12)", () => {
  test("changes only when someone strictly overtakes the holder", async () => {
    const s = await running(greens(6, 2));
    // A1 + B1 both reach 2: tie → alphabetical, A1 gets the hat.
    const e1 = await s.play(s.a1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e1, success: true });
    expect((await s.game()).hatHolderId).toBe(s.a1.id);
    expect((await s.feed()).filter((f) => f.type === "hat_changed").map((f) => f.text)).toEqual([
      "Die Weihnachtsmütze wandert zu A1.",
    ]);

    // C1 + B2 reach 2 as well: equal, not more → A1 keeps it.
    const e2 = await s.play(s.c1, s.b2);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.c1.token, encounterId: e2, success: true });
    expect((await s.game()).hatHolderId).toBe(s.a1.id);

    // C1 plays B1 → C1 and B1 have 4 > 2 → B1 (alphabetical among the best).
    const e3 = await s.play(s.c1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.c1.token, encounterId: e3, success: true });
    expect((await s.game()).hatHolderId).toBe(s.b1.id);
    expect((await s.feed()).filter((f) => f.type === "hat_changed")).toHaveLength(2);
  });

  test("FR-36a: only the leader's own view says so, with the time of the change", async () => {
    const s = await running(greens(6, 2));
    const view = async (token: string) => (await s.t.query(api.players.me, { sessionToken: token }))!;
    expect((await view(s.a1.token)).isLeader).toBe(false);

    const e1 = await s.play(s.a1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e1, success: true });
    const a1 = await view(s.a1.token);
    expect(a1.isLeader).toBe(true);
    expect(a1.leaderSince).toBe((await s.game()).hatChangedAt);
    expect(await view(s.b1.token)).toMatchObject({ isLeader: false, leaderSince: null });

    // B1 overtakes: the leader changes, with a new timestamp for the pop-up.
    const e2 = await s.play(s.c1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.c1.token, encounterId: e2, success: true });
    expect((await view(s.a1.token)).isLeader).toBe(false);
    expect((await view(s.b1.token)).leaderSince).toEqual(expect.any(Number));
  });
});

describe("phases and admin", () => {
  test("game.start: LOBBY → RUNNING once, with a feed event; admin only", async () => {
    const s = await setup(0);
    await expect(s.t.mutation(api.game.start, { adminToken: "nope" })).rejects.toThrow();
    expect(await s.t.mutation(api.game.start, { adminToken: s.adminToken })).toEqual({ ok: true });
    expect((await s.game()).phase).toBe("RUNNING");
    expect(await s.t.mutation(api.game.start, { adminToken: s.adminToken })).toEqual({ ok: false, reason: "wrong_phase" });
    expect((await s.feed()).map((f) => f.type)).toEqual(["game_started"]);
  });

  test("results are refused after FINISHED", async () => {
    const s = await running(greens(3));
    const e = await s.play(s.a1, s.b1);
    await s.setPhase("FINISHED");
    expect(await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: true })).toEqual({
      ok: false,
      reason: "game_finished",
    });
  });

  test("the sample Päckli file imports cleanly; re-import updates and keeps usage", async () => {
    const s = await setup(0);
    const first = await s.t.mutation(api.paeckli.importJson, { adminToken: s.adminToken, paeckli: sample });
    expect(first).toEqual({ ok: true, inserted: sample.length, updated: 0 });
    await s.t.run(async (ctx) => {
      const p = (await ctx.db.query("paeckli").first())!;
      await ctx.db.patch("paeckli", p._id, { useCount: 4 });
    });
    const again = await s.t.mutation(api.paeckli.importJson, { adminToken: s.adminToken, paeckli: sample });
    expect(again).toEqual({ ok: true, inserted: 0, updated: sample.length });
    const list = await s.t.query(api.paeckli.list, { adminToken: s.adminToken });
    expect(list.some((p) => p.useCount === 4)).toBe(true);
    expect(list.filter((p) => p.color === "red").length).toBeGreaterThan(0);
  });

  test("invalid Päckli are reported and nothing is imported", async () => {
    const s = await setup(0);
    const result = await s.t.mutation(api.paeckli.importJson, {
      adminToken: s.adminToken,
      paeckli: [
        { id: "ok", color: "green", topic: "T", value: 1, title: "T", instructions: "I" },
        { id: "bad value", color: "green", topic: "T", value: 0, title: "T", instructions: "I" },
        { id: "ok", color: "red", topic: "T", value: 2, title: "T", instructions: "I" },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.length).toBe(2);
    expect(await s.t.query(api.paeckli.list, { adminToken: s.adminToken })).toHaveLength(0);
  });
});
