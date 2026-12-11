import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

type Extra = Partial<Omit<Doc<"paeckli">, "_id" | "_creationTime">>;

/** Running game, A1 (Blau), B1 + B2 (Gelb), C1 (Pink), no Päckli yet. */
async function running() {
  const s = await setup(0);
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  const b2 = await s.addTo(1, "B2");
  const c1 = await s.addTo(2, "C1");
  await s.setPhase("RUNNING");
  const add = (key: string, extra: Extra = {}) =>
    s.t.run((ctx) =>
      ctx.db.insert("paeckli", {
        key,
        color: "green",
        topic: key,
        value: 1,
        title: key,
        instructions: `Anleitung ${key}`,
        requiresAnswer: false,
        enabled: true,
        useCount: 0,
        ...extra,
      }),
    );
  const offer = async (from: { token: string }, to: { id: Id<"players"> }) => {
    const o = await s.t.mutation(api.challenge.createOffer, { sessionToken: from.token, targetId: to.id });
    if (!o.ok) throw new Error(o.reason);
    return o;
  };
  const request = (from: { token: string }, offerId: Id<"offers">, paeckliId: Id<"paeckli">) =>
    s.t.mutation(api.encounters.request, { sessionToken: from.token, offerId, paeckliId });
  return { ...s, a1, b1, b2, c1, add, offer, request };
}

describe("Päckli rules: pinned, oncePerPlayer, exclusive", () => {
  test("pinned: always in the offer, at most one per offer", async () => {
    const s = await running();
    for (let i = 0; i < 6; i++) await s.add(`g${i}`);
    const pinA = await s.add("pin-a", { pinned: true });
    const pinB = await s.add("pin-b", { pinned: true });
    for (let i = 0; i < 10; i++) {
      const o = await s.offer(s.a1, s.b1);
      const pinned = o.paeckli.filter((p) => p.paeckliId === pinA || p.paeckliId === pinB);
      expect(pinned).toHaveLength(1);
      expect(o.paeckli).toHaveLength(3);
    }
  });

  test("oncePerPlayer: gone for a pair once both completed it; a failed try doesn't count", async () => {
    const s = await running();
    for (let i = 0; i < 4; i++) await s.add(`g${i}`);
    const book = await s.add("gaestebuch", { pinned: true, oncePerPlayer: true });

    const playBook = async (success: boolean) => {
      // C1 is alone in Pink, so the round rule allows playing C1 again.
      const o = await s.offer(s.a1, s.c1);
      expect(o.paeckli.map((p) => p.paeckliId)).toContain(book);
      const req = await s.request(s.a1, o.offerId, book);
      if (!req.ok) throw new Error(req.reason);
      await s.t.mutation(api.encounters.accept, { sessionToken: s.c1.token, encounterId: req.encounterId });
      await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: req.encounterId, success });
    };
    await playBook(false);
    await playBook(true); // still offered after a failure

    // A1 and C1 both have it now: not drawn, and a stale offer can't take it.
    const stale = (await s.t.run((ctx) => ctx.db.query("offers").collect())).at(-1)!;
    const fresh = await s.offer(s.a1, s.c1);
    expect(fresh.paeckli.map((p) => p.paeckliId)).not.toContain(book);
    await s.t.run((ctx) => ctx.db.patch("offers", stale._id, { consumed: false }));
    expect(await s.request(s.a1, stale._id, book)).toEqual({ ok: false, reason: "paeckli_unavailable" });

    // A1 + B1: B1 hasn't done it, so the pair is eligible although A1 has.
    const withB = await s.offer(s.a1, s.b1);
    expect(withB.paeckli.map((p) => p.paeckliId)).toContain(book);
  });

  test("exclusive: locked from request until the encounter ends; send back skips it", async () => {
    const s = await running();
    for (let i = 0; i < 4; i++) await s.add(`g${i}`, { value: 2 });
    const jenga = await s.add("jenga", { pinned: true, exclusive: true, value: 2 });

    const o1 = await s.offer(s.a1, s.b1);
    const o2 = await s.offer(s.c1, s.b2);
    expect(o2.paeckli.map((p) => p.paeckliId)).toContain(jenga);

    const r1 = await s.request(s.a1, o1.offerId, jenga);
    if (!r1.ok) throw new Error(r1.reason);
    // The stored offer still lists it, but choosing it is refused; new offers skip it.
    expect(await s.request(s.c1, o2.offerId, jenga)).toEqual({ ok: false, reason: "paeckli_busy" });
    expect((await s.offer(s.c1, s.b2)).paeckli.map((p) => p.paeckliId)).not.toContain(jenga);

    // Declined → free again.
    await s.t.mutation(api.encounters.decline, { sessionToken: s.b1.token, encounterId: r1.encounterId });
    const o3 = await s.offer(s.c1, s.b2);
    expect(o3.paeckli.map((p) => p.paeckliId)).toContain(jenga);

    // C1–B2 play another Päckli and send it back while A1–B1 hold Jenga: Jenga is skipped.
    const r2 = await s.request(s.c1, o3.offerId, o3.paeckli.find((p) => p.paeckliId !== jenga)!.paeckliId);
    if (!r2.ok) throw new Error(r2.reason);
    await s.t.mutation(api.encounters.accept, { sessionToken: s.b2.token, encounterId: r2.encounterId });
    const o4 = await s.offer(s.a1, s.b1);
    const r3 = await s.request(s.a1, o4.offerId, jenga);
    if (!r3.ok) throw new Error(r3.reason);
    for (let i = 0; i < 5; i++) {
      const before = (await s.encounter(r2.encounterId)).paeckliId;
      if ((await s.encounter(r2.encounterId)).sentBack) break;
      await s.t.mutation(api.encounters.sendBack, { sessionToken: s.c1.token, encounterId: r2.encounterId });
      const after = (await s.encounter(r2.encounterId)).paeckliId;
      expect(after).not.toBe(jenga);
      expect(after).not.toBe(before);
    }
  });
});

describe("goal, material, solution, answers for red", () => {
  test("material before opening, goal once opened, solution only after the result and in the feed", async () => {
    const s = await running();
    await s.setFamily(s.a1.familyId, { duelUnlocked: true, points: 0 });
    await s.setFamily(s.b1.familyId, { duelUnlocked: true, points: 0 });
    for (let i = 0; i < 3; i++) await s.add(`g${i}`);
    const piano = await s.add("klavier", {
      color: "red",
      material: "Papier und Stift",
      goal: "Wer näher dran ist, gewinnt.",
      solution: "88",
      requiresAnswer: true,
      answerPrompt: "Eure Schätzungen",
      feedWin: "{winner} gewinnt ({answer}). Lösung: {solution}.",
    });

    const o = await s.offer(s.a1, s.b1);
    const red = o.paeckli.find((p) => p.paeckliId === piano)!;
    expect(red.material).toBe("Papier und Stift");
    expect(JSON.stringify(o)).not.toContain("88");

    const r = await s.request(s.a1, o.offerId, piano);
    if (!r.ok) throw new Error(r.reason);
    await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: r.encounterId });
    const active = (await s.t.query(api.encounters.mine, { sessionToken: s.b1.token }))!;
    expect(active.open?.state === "ACTIVE" && active.open.paeckli.goal).toBe("Wer näher dran ist, gewinnt.");
    expect(JSON.stringify(active)).not.toContain("88");

    // Red with requiresAnswer: no answer, no result.
    expect(await s.t.mutation(api.encounters.iLost, { sessionToken: s.b1.token, encounterId: r.encounterId })).toEqual({
      ok: false,
      reason: "answer_required",
    });
    const long = "Ruth: Umzug · Max: neuer Job · ".repeat(5);
    await s.t.mutation(api.encounters.iLost, { sessionToken: s.b1.token, encounterId: r.encounterId, answer: long });
    expect((await s.encounter(r.encounterId)).answer).toHaveLength(100);

    const after = (await s.t.query(api.encounters.mine, { sessionToken: s.a1.token }))!;
    expect(after.lastEnded?.solution).toBe("88");
    const feed = await s.feed();
    expect(feed.at(-1)!.text).toMatch(/^A1 gewinnt \(Ruth: Umzug.*\)\. Lösung: 88\.$/);
  });

  test("import accepts the new fields and an aborted encounter shows no solution", async () => {
    const s = await running();
    const result = await s.t.mutation(api.paeckli.importJson, {
      adminToken: s.adminToken,
      paeckli: [
        {
          id: "gaestebuch",
          color: "green",
          topic: "Gästebuch",
          value: 2,
          title: "Gästebuch",
          instructions: "Schreibt etwas ins Gästebuch.",
          goal: "Geschafft, wenn euer Eintrag steht.",
          material: "Gästebuch und Stift",
          solution: null,
          pinned: true,
          oncePerPlayer: true,
          exclusive: true,
        },
      ],
    });
    expect(result).toMatchObject({ ok: true, inserted: 1 });
    const stored = (await s.t.run((ctx) => ctx.db.query("paeckli").first()))!;
    expect(stored).toMatchObject({ pinned: true, oncePerPlayer: true, exclusive: true, material: "Gästebuch und Stift" });
    expect(stored.solution).toBeUndefined();

    await s.add("quiz", { solution: "42" });
    await s.add("other");
    const o = await s.offer(s.a1, s.b1);
    const quiz = (await s.t.run((ctx) => ctx.db.query("paeckli").collect())).find((p) => p.key === "quiz")!._id;
    if (!o.paeckli.some((p) => p.paeckliId === quiz)) return; // not drawn this time; the reveal path is covered above
    const r = await s.request(s.a1, o.offerId, quiz);
    if (!r.ok) throw new Error(r.reason);
    await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: r.encounterId });
    await s.t.mutation(api.encounters.abort, { sessionToken: s.a1.token, encounterId: r.encounterId });
    expect((await s.t.query(api.encounters.mine, { sessionToken: s.a1.token }))!.lastEnded?.solution).toBeNull();
  });
});

describe("admin edits and deletes Päckli (FR-53)", () => {
  const fieldsOf = async (s: Awaited<ReturnType<typeof running>>, id: Id<"paeckli">) =>
    (await s.t.query(api.paeckli.list, { adminToken: s.adminToken })).find((p) => p.paeckliId === id)!.fields;

  test("edit: same checks as the import; key, usage, photo and enabled stay", async () => {
    const s = await running();
    const photoId = await s.t.run((ctx) => ctx.storage.store(new Blob(["x"], { type: "image/jpeg" })));
    const id = await s.add("quiz", { useCount: 3, enabled: false, photoId, pinned: true, material: "Stift" });
    const fields = await fieldsOf(s, id);
    const update = (changes: Partial<typeof fields>) =>
      s.t.mutation(api.paeckli.update, { adminToken: s.adminToken, paeckliId: id, fields: { ...fields, ...changes } });

    expect(await update({ title: " Neu ", value: 3, material: "", pinned: false, color: "red", feedWin: "{winner}!" })).toEqual({ ok: true });
    const p = (await s.t.run((ctx) => ctx.db.get("paeckli", id)))!;
    expect(p).toMatchObject({ key: "quiz", title: "Neu", value: 3, color: "red", feedWin: "{winner}!", useCount: 3, enabled: false, photoId });
    expect(p.material).toBeUndefined();
    expect(p.pinned).toBeUndefined();

    for (const bad of [{ value: 0 }, { title: " " }, { requiresAnswer: true }, { feedWin: "x" }, { maxUses: 0 }]) {
      expect(await update(bad)).toMatchObject({ ok: false, reason: "invalid_paeckli" });
    }
    await expect(s.t.mutation(api.paeckli.update, { adminToken: "wrong", paeckliId: id, fields })).rejects.toThrow();
  });

  test("while played: text can change, color and delete are refused; afterwards delete works", async () => {
    const s = await running();
    const id = await s.add("solo");
    const photoId = await s.t.run((ctx) => ctx.storage.store(new Blob(["x"], { type: "image/jpeg" })));
    await s.t.run((ctx) => ctx.db.patch("paeckli", id, { photoId }));
    const o = await s.offer(s.a1, s.b1);
    const stale = await s.offer(s.c1, s.b2);
    const r = await s.request(s.a1, o.offerId, id);
    if (!r.ok) throw new Error(r.reason);
    const remove = () => s.t.mutation(api.paeckli.remove, { adminToken: s.adminToken, paeckliId: id });

    expect(await remove()).toEqual({ ok: false, reason: "paeckli_in_play" }); // PENDING
    await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId: r.encounterId });
    expect(await remove()).toEqual({ ok: false, reason: "paeckli_in_play" }); // ACTIVE
    const fields = await fieldsOf(s, id);
    const update = (changes: Partial<typeof fields>) =>
      s.t.mutation(api.paeckli.update, { adminToken: s.adminToken, paeckliId: id, fields: { ...fields, ...changes } });
    expect(await update({ color: "red" })).toEqual({ ok: false, reason: "paeckli_in_play" });
    expect(await update({ instructions: "Klarer.", value: 5 })).toEqual({ ok: true });

    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: r.encounterId, success: true });
    // The running encounter kept the value it was requested with.
    expect((await s.t.run((ctx) => ctx.db.get("players", s.a1.id)))!.points).toBe(1);

    await expect(s.t.mutation(api.paeckli.remove, { adminToken: "wrong", paeckliId: id })).rejects.toThrow();
    expect(await remove()).toEqual({ ok: true });
    expect(await remove()).toEqual({ ok: false, reason: "already_done" });
    expect(await s.t.run((ctx) => ctx.db.system.get("_storage", photoId))).toBeNull();
    // An offer drawn before the delete, and the history, still work.
    expect(await s.request(s.c1, stale.offerId, id)).toEqual({ ok: false, reason: "paeckli_unavailable" });
    expect((await s.t.query(api.encounters.adminList, { adminToken: s.adminToken }))[0].title).toBe("?");
    expect((await s.t.query(api.encounters.mine, { sessionToken: s.a1.token }))!.lastEnded?.state).toBe("COMPLETED");
  });
});
