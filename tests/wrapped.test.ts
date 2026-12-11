import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

async function finishedGame() {
  const s = await setup(0);
  await s.seedPaeckli(9, 3);
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  const c1 = await s.addTo(2, "C1");
  await s.setPhase("RUNNING");
  for (const [x, y] of [[a1, b1], [a1, c1], [b1, c1]] as const) {
    const e = await s.play(x, y);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: x.token, encounterId: e, success: true });
  }
  await s.setPhase("FINISHED");
  /** Steps the TV finale to `step` (clamped to the last, the analytics). */
  const toLastStep = async () => {
    for (let i = 0; i < 20; i++) {
      const r = await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "next" });
      if (r.ok && r.step === r.last) return;
    }
  };
  return { ...s, a1, b1, c1, toLastStep };
}

describe("final screen (FR-59)", () => {
  test("hidden until the TV shows the analytics, then only the own stats", async () => {
    const s = await finishedGame();
    expect(await s.t.query(api.wrapped.mine, { sessionToken: s.a1.token })).toBeNull();
    await s.t.mutation(api.game.finaleStep, { adminToken: s.adminToken, direction: "next" });
    expect(await s.t.query(api.wrapped.mine, { sessionToken: s.a1.token })).toBeNull();

    await s.toLastStep();
    const w = (await s.t.query(api.wrapped.mine, { sessionToken: s.a1.token }))!;
    expect(w.name).toBe("A1");
    expect(w.stats).toMatchObject({ played: 2, greenDone: 2, started: 2, challenged: 0, opponents: 2, familiesMet: 2 });
    expect(w.stats.points).toBeGreaterThan(0);
    expect(w.photos.answer).toBeNull();
    // Nobody else's points or names beyond the own stats.
    expect(JSON.stringify(w)).not.toContain("B1");
  });
});

describe("photos of the evening (FR-60)", () => {
  test("choices, email check, decline keeps an email, admin list, share URL, reset", async () => {
    const s = await finishedGame();
    await s.toLastStep();
    const save = (who: { token: string }, choice: "upload" | "receive" | "decline", email?: string) =>
      s.t.mutation(api.wrapped.savePhotoChoice, { sessionToken: who.token, choice, email });

    expect(await save(s.a1, "upload", "kein-mail")).toEqual({ ok: false, reason: "invalid_email" });
    expect(await save(s.a1, "upload", " anna@example.ch ")).toEqual({ ok: true });
    expect(await save(s.b1, "receive", "beat@example.ch")).toEqual({ ok: true });
    expect(await save(s.c1, "decline")).toEqual({ ok: true });
    expect(await save(s.a1, "decline")).toEqual({ ok: true }); // keeps the email

    const a = (await s.t.query(api.wrapped.mine, { sessionToken: s.a1.token }))!;
    expect(a.photos.answer).toEqual({ email: "anna@example.ch", uploadOpened: true, declined: false });

    const list = await s.t.query(api.wrapped.adminList, { adminToken: s.adminToken });
    expect(list.rows.map((r) => [r.name, r.email, r.uploadOpened, r.declined])).toEqual([
      ["A1", "anna@example.ch", true, false],
      ["B1", "beat@example.ch", false, false],
      ["C1", null, false, true],
    ]);

    expect(await s.t.mutation(api.wrapped.setShareUrl, { adminToken: s.adminToken, url: "http://x" })).toEqual({
      ok: false,
      reason: "invalid_url",
    });
    await s.t.mutation(api.wrapped.setShareUrl, { adminToken: s.adminToken, url: "https://www.dropbox.com/request/abc" });
    expect((await s.t.query(api.wrapped.mine, { sessionToken: s.b1.token }))!.photos.shareUrl).toBe(
      "https://www.dropbox.com/request/abc",
    );

    await s.t.mutation(api.game.reset, { adminToken: s.adminToken, confirm: "RESET" });
    expect(await s.t.run((ctx) => ctx.db.query("photoSignups").collect())).toEqual([]);
    // The link is configuration and stays.
    expect((await s.t.query(api.wrapped.adminList, { adminToken: s.adminToken })).shareUrl).toBe("https://www.dropbox.com/request/abc");
  });

  test("before FINISHED a choice is refused", async () => {
    const s = await setup(0);
    const a1 = await s.addTo(0, "A1");
    expect(await s.t.mutation(api.wrapped.savePhotoChoice, { sessionToken: a1.token, choice: "receive", email: "a@b.ch" })).toEqual({
      ok: false,
      reason: "wrong_phase",
    });
  });
});
