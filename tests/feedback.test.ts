import { describe, expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import { setup } from "./helpers";

const empty = { ratings: {}, answers: {} };

describe("feedback (FR-61)", () => {
  test("anonymous submit, every field optional, double tap saves once", async () => {
    const s = await setup(0);
    const r1 = await s.t.mutation(api.feedback.submit, {
      clientId: "form-aaaaaaaa",
      ratings: { enriched: 5, again: 4 },
      answers: { keep: "  Die Familien!  ", change: "   " },
    });
    expect(r1).toEqual({ ok: true });
    // Same form again: no second entry.
    expect(
      await s.t.mutation(api.feedback.submit, { clientId: "form-aaaaaaaa", ratings: { enriched: 1 }, answers: {} }),
    ).toEqual({ ok: true });
    await s.t.mutation(api.feedback.submit, {
      clientId: "form-bbbbbbbb",
      name: " Anna ",
      ratings: {},
      answers: { other: "Danke!" },
    });

    const rows = await s.t.query(api.feedback.adminList, { adminToken: s.adminToken });
    expect(rows).toHaveLength(2);
    const anon = rows.find((r) => r.name === null)!;
    expect(anon.ratings).toEqual({ enriched: 5, again: 4 });
    expect(anon.answers).toEqual({ keep: "Die Familien!" });
    expect(rows.find((r) => r.name === "Anna")!.answers).toEqual({ other: "Danke!" });
  });

  test("rejects empty, unknown keys, out-of-range ratings and too long text", async () => {
    const s = await setup(0);
    const submit = (args: Partial<Parameters<typeof api.feedback.submit>[0]> & object) =>
      s.t.mutation(api.feedback.submit, { clientId: "form-cccccccc", ...empty, ...args });
    expect(await submit({ answers: { keep: "  " } })).toEqual({ ok: false, reason: "feedback_empty" });
    expect(await submit({ ratings: { nope: 3 } })).toEqual({ ok: false, reason: "invalid_feedback" });
    expect(await submit({ ratings: { enriched: 6 } })).toEqual({ ok: false, reason: "invalid_feedback" });
    expect(await submit({ ratings: { enriched: 2.5 } })).toEqual({ ok: false, reason: "invalid_feedback" });
    expect(await submit({ answers: { other: "x".repeat(2001) } })).toEqual({ ok: false, reason: "feedback_too_long" });
    expect(await submit({ clientId: "x", ratings: { enriched: 3 } })).toEqual({ ok: false, reason: "invalid_feedback" });
    expect(await s.t.query(api.feedback.adminList, { adminToken: s.adminToken })).toHaveLength(0);
  });

  test("admin only list and remove; kept on game reset", async () => {
    const s = await setup(0);
    await s.t.mutation(api.feedback.submit, { clientId: "form-dddddddd", ratings: { appEasy: 5 }, answers: {} });
    await expect(s.t.query(api.feedback.adminList, { adminToken: "wrong" })).rejects.toThrow();

    await s.t.mutation(api.game.reset, { adminToken: s.adminToken, confirm: "RESET" });
    const rows = await s.t.query(api.feedback.adminList, { adminToken: s.adminToken });
    expect(rows).toHaveLength(1);

    await s.t.mutation(api.feedback.remove, { adminToken: s.adminToken, feedbackId: rows[0].feedbackId });
    expect(await s.t.mutation(api.feedback.remove, { adminToken: s.adminToken, feedbackId: rows[0].feedbackId })).toEqual({
      ok: true,
    });
    expect(await s.t.query(api.feedback.adminList, { adminToken: s.adminToken })).toHaveLength(0);
  });
});
