import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { finaleStages } from "../convex/lib/finale";
import { rank } from "../convex/lib/ranking";
import { setup } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Running game: A1, A2 (Blau), B1, B2 (Gelb), C1 (Pink); 9 green + 3 red Päckli. */
async function running() {
  const s = await setup(0);
  await s.seedPaeckli(9, 3);
  const a1 = await s.addTo(0, "A1");
  const a2 = await s.addTo(0, "A2");
  const b1 = await s.addTo(1, "B1");
  const b2 = await s.addTo(1, "B2");
  const c1 = await s.addTo(2, "C1");
  await s.t.mutation(api.game.start, { adminToken: s.adminToken });
  return { ...s, a1, a2, b1, b2, c1 };
}
type S = Awaited<ReturnType<typeof running>>;

const win = (s: S, e: Awaited<ReturnType<S["play"]>>, token: string) =>
  s.t.mutation(api.encounters.greenResult, { sessionToken: token, encounterId: e, success: true });

describe("ranking (FR-33)", () => {
  test("competition ranking 1, 2, 2, 4 with alphabetical ties", () => {
    const ranked = rank([
      { name: "Zoe", points: 5 },
      { name: "Bea", points: 3 },
      { name: "Anna", points: 3 },
      { name: "Max", points: 1 },
    ]);
    expect(ranked.map((r) => [r.place, r.name])).toEqual([
      [1, "Zoe"],
      [2, "Anna"],
      [2, "Bea"],
      [4, "Max"],
    ]);
  });
});

describe("TV (FR-37, acceptance 16, 17)", () => {
  test("acceptance 17: no points before FINISHED, points after", async () => {
    const s = await running();
    await win(s, await s.play(s.a1, s.b1), s.a1.token);
    const tv = await s.t.query(api.tv.state, {});
    expect(JSON.stringify(tv)).not.toMatch(/"points"/);
    expect(tv.finale).toBeNull();
    // Ranking still reflects the points: Blau and Gelb share 1st, Pink 3rd.
    expect(tv.familyRanking.map((f) => [f.place, f.name])).toEqual([
      [1, "Familie Blau"],
      [1, "Familie Gelb"],
      [3, "Familie Orange"],
      [3, "Familie Pink"],
    ]);
    expect(tv.topPlayers.find((p) => p.hasHat)?.name).toBe("A1");

    await s.setPhase("FINISHED");
    const after = await s.t.query(api.tv.state, {});
    expect(after.familyRanking[0]).toMatchObject({ points: expect.any(Number) });
    // Podium: only players with points; A1 and B1 share 1st place.
    expect(after.finale?.podium.map((p) => [p.place, p.name])).toEqual([
      [1, "A1"],
      [1, "B1"],
    ]);
  });

  test("acceptance 16: hidden feed lines disappear; only the last 5 are shown", async () => {
    const s = await running();
    for (let i = 0; i < 6; i++) {
      await s.t.run((ctx) => ctx.db.insert("feed", { type: "test", text: `Zeile ${i}`, familyIds: [], playerIds: [], hidden: false }));
    }
    let tv = await s.t.query(api.tv.state, {});
    expect(tv.feed.map((f) => f.text)).toEqual(["Zeile 5", "Zeile 4", "Zeile 3", "Zeile 2", "Zeile 1"]);
    await s.t.run(async (ctx) => {
      const row = (await ctx.db.query("feed").collect()).find((f) => f.text === "Zeile 5")!;
      await ctx.db.patch("feed", row._id, { hidden: true });
    });
    tv = await s.t.query(api.tv.state, {});
    expect(tv.feed[0].text).toBe("Zeile 4");
  });
});

describe("Tschüss (FR-21, acceptance 11)", () => {
  test("vanishes from lists and the top 5, family keeps points, hat moves on", async () => {
    const s = await running();
    await win(s, await s.play(s.a1, s.b1), s.a1.token); // A1, B1: 2 or more points; A1 has the hat
    expect((await s.game()).hatHolderId).toBe(s.a1.id);
    const blauBefore = (await s.family(s.a1.familyId)).points;

    expect(await s.t.mutation(api.players.leave, { sessionToken: s.a1.token })).toEqual({ ok: true });
    expect(await s.t.mutation(api.players.leave, { sessionToken: s.a1.token })).toEqual({ ok: false, reason: "already_done" });

    expect((await s.family(s.a1.familyId)).points).toBe(blauBefore);
    expect((await s.game()).hatHolderId).toBe(s.b1.id);
    const tv = await s.t.query(api.tv.state, {});
    expect(tv.topPlayers.map((p) => p.name)).not.toContain("A1");
    const list = await s.t.query(api.challenge.list, { sessionToken: s.c1.token });
    expect(list!.families.flatMap((f) => f.members).map((m) => m.name)).not.toContain("A1");
    expect((await s.feed()).map((f) => f.text)).toContain("A1 verabschiedet sich.");
    // Own family tab still lists them, marked as gone.
    const me = await s.t.query(api.players.me, { sessionToken: s.a2.token });
    expect(me!.members.find((m) => m.name === "A1")).toMatchObject({ gone: true });
  });

  test("leaving ends the open encounter without points", async () => {
    const s = await running();
    const pending = await s.requestFrom(s.a1, s.b1);
    await s.t.mutation(api.players.leave, { sessionToken: s.b1.token });
    expect((await s.encounter(pending)).state).toBe("DECLINED");
    expect((await s.player(s.a1.id)).openEncounterId).toBeUndefined();

    const active = await s.play(s.a2, s.c1);
    await s.t.mutation(api.players.leave, { sessionToken: s.a2.token });
    expect((await s.encounter(active)).state).toBe("ABORTED");
    expect((await s.player(s.c1.id)).points).toBe(0);
  });
});

describe("family tab (FR-13, FR-20)", () => {
  test("rename by a member creates a feed event; length is checked", async () => {
    const s = await running();
    expect(await s.t.mutation(api.families.rename, { sessionToken: s.a1.token, name: "  Die   Elche " })).toEqual({ ok: true });
    expect((await s.family(s.a1.familyId)).name).toBe("Die Elche");
    expect(await s.t.mutation(api.families.rename, { sessionToken: s.a1.token, name: "x".repeat(25) })).toEqual({
      ok: false,
      reason: "invalid_family_name",
    });
    // A2's chat: the game-wide start (system message), then A1's rename, sent by A1.
    const chat = async (sessionToken: string) =>
      (await s.t.query(api.players.familyFeed, { sessionToken, paginationOpts: { numItems: 50, cursor: null } })).page.reverse();
    expect((await chat(s.a2.token)).map((f) => [f.text, f.actor?.name ?? null, f.actor?.isMe ?? null])).toEqual([
      ["Das Spiel hat begonnen. Viel Spass!", null, null],
      ["Familie Blau heisst jetzt «Die Elche».", "A1", false],
    ]);
    expect((await chat(s.a1.token)).at(-1)!.actor?.isMe).toBe(true);
    // Other families only see the game-wide event.
    expect((await chat(s.b1.token)).map((f) => f.type)).toEqual(["game_started"]);
  });

  test("FR-20: the family chat can be paged back to the start; other families' and hidden events stay out", async () => {
    const s = await running();
    await s.t.run(async (ctx) => {
      for (let i = 1; i <= 90; i++) {
        const own = i % 3 === 0; // 30 for Blau, 60 for Gelb
        await ctx.db.insert("feed", {
          type: "green_success",
          text: `${own ? "Blau" : "Gelb"} ${i}`,
          familyIds: [own ? s.a1.familyId : s.b1.familyId],
          playerIds: [],
          hidden: i === 45,
        });
      }
    });

    const texts: string[] = [];
    let cursor: string | null = null;
    for (let pages = 0; pages < 20; pages++) {
      const page: { page: { text: string }[]; isDone: boolean; continueCursor: string } = await s.t.query(api.players.familyFeed, {
        sessionToken: s.a1.token,
        paginationOpts: { numItems: 20, cursor },
      });
      texts.push(...page.page.map((f) => f.text));
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    const blau = Array.from({ length: 30 }, (_, k) => 90 - 3 * k).filter((i) => i !== 45).map((i) => `Blau ${i}`);
    expect(texts).toEqual([...blau, "Das Spiel hat begonnen. Viel Spass!"]);
  });
});

describe("phases (FR-42–45, acceptance 13, 14)", () => {
  test("acceptance 13: countdown blocks new requests at once, open ones finish, FAMILIENRUNDE at 0", async () => {
    vi.useFakeTimers();
    const s = await running();
    const active = await s.play(s.a1, s.b1);
    const pending = await s.requestFrom(s.a2, s.c1);

    expect(await s.t.mutation(api.game.startCountdown, { adminToken: s.adminToken, minutes: 10 })).toEqual({ ok: true });
    expect((await s.t.query(api.game.status, {})).phase).toBe("COUNTDOWN");
    expect(await s.t.mutation(api.challenge.createOffer, { sessionToken: s.b2.token, targetId: s.a1.id })).toMatchObject({
      reason: "not_running",
    });
    // A request made before may still be accepted, and an active one finishes with points.
    expect(await s.t.mutation(api.encounters.accept, { sessionToken: s.c1.token, encounterId: pending })).toEqual({ ok: true });
    expect(await win(s, active, s.b1.token)).toEqual({ ok: true });
    expect((await s.player(s.b1.id)).points).toBeGreaterThan(0);

    vi.advanceTimersByTime(10 * 60_000 + 1);
    await s.t.finishInProgressScheduledFunctions();
    expect((await s.t.query(api.game.status, {})).phase).toBe("FAMILIENRUNDE");
  });

  test("acceptance 14: results → FINISHED, open encounters aborted, finale steps", async () => {
    const s = await running();
    const open = await s.play(s.a1, s.b1);
    await s.t.mutation(api.game.startCountdown, { adminToken: s.adminToken, minutes: 1 });
    const families = await s.families();
    const table = [30, 20, 10, 0];
    const entries = families.map((f, i) => ({ familyId: f._id, place: i + 1, points: table[i] }));

    const submit = (game: number, e = entries) => s.t.mutation(api.game.submitFamilienrunde, { adminToken: s.adminToken, game, entries: e });
    expect(await submit(1, entries.slice(1))).toEqual({ ok: false, reason: "invalid_results" });
    // Three games; the quiz (game 3) needs games 1 and 2.
    expect(await submit(3)).toEqual({ ok: false, reason: "games_missing" });
    const finish = () => s.t.mutation(api.game.finish, { adminToken: s.adminToken });
    const quizFor = (token: string) => s.t.query(api.quiz.forPlayer, { sessionToken: token });
    expect(await submit(1)).toEqual({ ok: true });
    expect((await s.game()).phase).toBe("FAMILIENRUNDE"); // the countdown ended early
    expect((await s.encounter(open)).state).toBe("ABORTED");
    // FR-44a: no questions yet after game 1.
    expect(await quizFor(s.a1.token)).toBeNull();
    expect((await s.t.query(api.tv.state, {})).quizQuestions).toBeNull();

    expect(await submit(2)).toEqual({ ok: true });
    // After games 1 and 2: the ten questions on TV and phones, no answers.
    const phone = (await quizFor(s.a1.token))!;
    expect(phone.questions).toHaveLength(10);
    expect(phone.questions.every((q) => q.answer === null)).toBe(true);
    expect((await s.t.query(api.tv.state, {})).quizQuestions).toHaveLength(10);
    // Revealing question 1 on the TV shows its answer on the phones too; the TV list gives way to the reveal.
    await s.t.mutation(api.quiz.step, { adminToken: s.adminToken, to: "next" });
    expect((await quizFor(s.a1.token))!.questions.map((q) => q.answer !== null)).toEqual([true, ...Array(9).fill(false)]);
    expect((await s.t.query(api.tv.state, {})).quizQuestions).toBeNull();

    // Game 3 is entered and correctable like the others; it doesn't end the game.
    expect(await finish()).toEqual({ ok: false, reason: "games_missing" });
    expect(await submit(3, entries.map((e) => ({ ...e, points: 0 })))).toEqual({ ok: true });
    expect(await submit(3)).toEqual({ ok: true });
    expect((await s.game()).phase).toBe("FAMILIENRUNDE");
    expect(await finish()).toEqual({ ok: true });

    expect((await s.game()).phase).toBe("FINISHED");
    expect(await quizFor(s.a1.token)).toBeNull();
    expect((await s.families()).map((f) => f.points)).toEqual(table.map((p) => 3 * p));
    expect((await s.feed()).some((f) => f.type === "familienrunde_result")).toBe(true);

    const tv = await s.t.query(api.tv.state, {});
    expect(tv.finale!.familiesLastToFirst.map((f) => f.points)).toEqual([0, 30, 60, 90]);
    // Nobody has personal points (the encounter was aborted): no podium steps.
    // intro, 4th, 3rd, 2nd + 1st, Danke, analytics → steps 0..5.
    expect(tv.finale!.lastStep).toBe(5);
    for (let i = 1; i <= 5; i++) {
      expect(await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "next" })).toMatchObject({ step: i });
    }
    expect((await s.t.query(api.tv.state, {})).finale!.stage).toEqual({ kind: "analytics" });
    expect((await s.t.query(api.analytics.tv, {}))!.families).toHaveLength(4);
    // Clamped at the last step.
    expect(await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "next" })).toMatchObject({ step: 5 });
    expect(await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "back" })).toMatchObject({ step: 4 });

    // Registration is closed now.
    expect(await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: open, success: true })).toMatchObject({
      ok: false,
    });
  });

  test("FR-44: a game entered again books only the difference", async () => {
    const s = await running();
    await s.t.mutation(api.game.startCountdown, { adminToken: s.adminToken, minutes: 1 });
    const families = await s.families();
    const submit = (points: number[]) =>
      s.t.mutation(api.game.submitFamilienrunde, {
        adminToken: s.adminToken,
        game: 1,
        entries: families.map((f, i) => ({ familyId: f._id, place: i + 1, points: points[i] })),
      });
    await submit([30, 20, 10, 0]);
    await submit([20, 30, 10, 5]); // corrected
    expect((await s.families()).map((f) => f.points)).toEqual([20, 30, 10, 5]);
    expect((await s.game()).familienrundeResults).toHaveLength(1);
    const ledgerSum = await s.t.run(async (ctx) =>
      (await ctx.db.query("ledger").collect()).filter((l) => l.refId === "familienrunde-1").reduce((a, l) => a + l.delta, 0),
    );
    expect(ledgerSum).toBe(65);
  });

  test("FR-44a quiz answers come from the played encounters and the feed", async () => {
    const s = await running();
    // A rename comes first in the feed but isn't a challenge, so it doesn't count for question 10.
    await s.t.mutation(api.families.rename, { sessionToken: s.c1.token, name: "Die Rentiere" });
    // A1 (Blau) vs B1 (Gelb) green success, A2 (Blau) vs B2 (Gelb) green, then C1 (Pink) challenges A1 and wins a duel.
    await win(s, await s.play(s.a1, s.b1), s.a1.token);
    await win(s, await s.play(s.a2, s.b2), s.a2.token);
    // Make duels possible: both families have points now; Pink needs some too and must not lead.
    await s.setFamily(s.c1.familyId, { duelUnlocked: true, points: 0 });
    const duel = await s.play(s.c1, s.a1, "red");
    expect(await s.t.mutation(api.encounters.iLost, { sessionToken: s.a1.token, encounterId: duel })).toEqual({ ok: true });
    // A declined request never counts.
    const declined = await s.requestFrom(s.b1, s.c1);
    await s.t.mutation(api.encounters.decline, { sessionToken: s.c1.token, encounterId: declined });

    const { answers } = await s.t.query(api.quiz.answers, { adminToken: s.adminToken });
    const by = Object.fromEntries(answers.map((a) => [a.key, a.winners.map((g) => g.map((f) => f.name).sort().join("+"))]));
    expect(by).toEqual({
      duel_win_rate: ["Die Rentiere"],
      duel_points_lost: ["Familie Blau"],
      duels_started: ["Die Rentiere"],
      green_collected: ["Familie Blau", "Familie Gelb"],
      green_points: expect.any(Array),
      most_encounters: ["Familie Blau"],
      fewest_encounters: ["Familie Orange"],
      most_challenged: ["Familie Gelb"], // targets: B1, B2 (Gelb), A1 (Blau)
      top_pair: ["Familie Blau+Familie Gelb"],
      first_feed: ["Familie Blau+Familie Gelb"], // A1 vs B1, the first finished encounter
    });
    expect(answers).toHaveLength(10);
    expect(answers.find((a) => a.key === "duel_win_rate")!.detail).toBe("1 von 1 Duellen gewonnen (100 %)");

    // The TV shows a question only in FAMILIENRUNDE, and no point details.
    await s.t.mutation(api.game.startCountdown, { adminToken: s.adminToken, minutes: 1 });
    await s.setPhase("FAMILIENRUNDE");
    expect((await s.t.query(api.tv.state, {})).quiz).toBeNull();
    await s.t.mutation(api.quiz.step, { adminToken: s.adminToken, to: "next" });
    await s.t.mutation(api.quiz.step, { adminToken: s.adminToken, to: "next" });
    const tv = await s.t.query(api.tv.state, {});
    expect(tv.quiz).toMatchObject({ step: 2, total: 10, detail: null });
    expect(tv.quiz!.winners[0][0].name).toBe("Familie Blau");
    expect(JSON.stringify(tv)).not.toMatch(/"points"/);
  });

  test("FR-45 sequence: 2nd and 1st family together; podium 3rd, 2nd, 1st one by one; analytics last", async () => {
    expect(finaleStages(4, [1, 2, 3])).toEqual([
      { kind: "intro" },
      { kind: "families", revealed: 1 },
      { kind: "families", revealed: 2 },
      { kind: "families", revealed: 4 },
      { kind: "players", fromPlace: 3 },
      { kind: "players", fromPlace: 2 },
      { kind: "players", fromPlace: 1 },
      { kind: "thanks" },
      { kind: "analytics" },
    ]);
    // Ties share a step; two families come out together.
    expect(finaleStages(2, [1, 1, 3]).map((s) => ("revealed" in s ? s.revealed : "fromPlace" in s ? `p${s.fromPlace}` : s.kind))).toEqual([
      "intro",
      2,
      "p3",
      "p1",
      "thanks",
      "analytics",
    ]);
  });

  test("the analytics reach the TV only once the game is finished", async () => {
    const s = await running();
    expect(await s.t.query(api.analytics.tv, {})).toBeNull();
  });

  test("phase changes are admin-only and in order", async () => {
    const s = await running();
    await expect(s.t.mutation(api.game.startCountdown, { adminToken: "nope", minutes: 5 })).rejects.toThrow();
    expect(await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "next" })).toEqual({
      ok: false,
      reason: "wrong_phase",
    });
    expect(await s.t.mutation(api.game.startCountdown, { adminToken: s.adminToken, minutes: 0 })).toEqual({
      ok: false,
      reason: "invalid_minutes",
    });
  });
});

describe("admin test tools", () => {
  test("reset wipes the game but keeps Päckli and printed cards (unclaimed)", async () => {
    const s = await setup(3);
    await s.seedPaeckli(6, 2);
    const anna = await s.register("Anna", "u30");
    await s.addTo(1, "Ben");
    await s.t.mutation(api.game.start, { adminToken: s.adminToken });
    await s.t.mutation(api.families.rename, { sessionToken: anna.sessionToken, name: "Die Elche" });

    expect(await s.t.mutation(api.game.reset, { adminToken: s.adminToken, confirm: "RESET" })).toEqual({ ok: true });
    const counts = await s.t.run(async (ctx) => ({
      players: (await ctx.db.query("players").collect()).length,
      sessions: (await ctx.db.query("sessions").collect()).length,
      feed: (await ctx.db.query("feed").collect()).length,
      paeckli: (await ctx.db.query("paeckli").collect()).length,
      cards: await ctx.db.query("cards").collect(),
    }));
    expect(counts).toMatchObject({ players: 0, sessions: 0, feed: 0, paeckli: 8 });
    expect(counts.cards).toHaveLength(3); // Ben's admin card is gone, printed cards stay
    expect(counts.cards.every((c) => c.playerId === undefined)).toBe(true);
    expect((await s.game()).phase).toBe("LOBBY");
    expect((await s.families()).map((f) => f.name)[0]).toBe("Familie Blau");
    // The printed card works again for a new registration.
    expect(await s.t.query(api.cards.status, { cardToken: s.cardTokens[0] })).toEqual({ kind: "unclaimed" });
  });

  test("deleting a card batch keeps claimed cards", async () => {
    const s = await setup(4);
    await s.register("Anna", "u30");
    const before = await s.t.query(api.cards.listForPrint, { adminToken: s.adminToken });
    expect(await s.t.mutation(api.cards.deleteBatch, { adminToken: s.adminToken, batch: before.batch! })).toEqual({
      ok: true,
      deleted: 3,
      keptClaimed: 1,
    });
    const after = await s.t.query(api.cards.listForPrint, { adminToken: s.adminToken });
    expect(after.batches).toEqual([{ batch: before.batch, total: 1, claimed: 1 }]);
    expect(await s.t.query(api.cards.status, { cardToken: s.cardTokens[1] })).toEqual({ kind: "unknown" });
  });
});
