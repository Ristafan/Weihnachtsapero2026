import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { FAMILY_COLORS, colorByKey, parseColor } from "../convex/lib/colors";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

async function running() {
  const s = await setup(0);
  await s.seedPaeckli(9, 3);
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  const b2 = await s.addTo(1, "B2");
  const c1 = await s.addTo(2, "C1");
  await s.t.mutation(api.game.start, { adminToken: s.adminToken });
  return { ...s, a1, b1, b2, c1 };
}

async function expectLedgerMatchesTotals(s: Awaited<ReturnType<typeof running>>) {
  const { ledger, players, families } = await s.t.run(async (ctx) => ({
    ledger: await ctx.db.query("ledger").collect(),
    players: await ctx.db.query("players").collect(),
    families: await ctx.db.query("families").collect(),
  }));
  for (const p of players) expect(ledger.filter((l) => l.playerId === p._id).reduce((a, l) => a + l.delta, 0)).toBe(p.points);
  for (const f of families) expect(ledger.filter((l) => l.familyId === f._id).reduce((a, l) => a + l.delta, 0)).toBe(f.points);
}

describe("players (FR-48)", () => {
  test("list shows family, points, status and the open encounter", async () => {
    const s = await running();
    await s.requestFrom(s.a1, s.b1);
    const { players } = await s.t.query(api.admin.players, { adminToken: s.adminToken });
    expect(players.map((p) => p.name)).toEqual(["A1", "B1", "B2", "C1"]);
    expect(players[0]).toMatchObject({ familyName: "Familie Blau", points: 0, status: "active", open: { state: "PENDING", otherName: "B1" } });
  });

  test("rename keeps names unique; move refuses busy players", async () => {
    const s = await running();
    const args = { adminToken: s.adminToken };
    expect(await s.t.mutation(api.admin.renamePlayer, { ...args, playerId: s.a1.id, name: "b1" })).toEqual({ ok: false, reason: "name_taken" });
    expect(await s.t.mutation(api.admin.renamePlayer, { ...args, playerId: s.a1.id, name: "Anna" })).toEqual({ ok: true });
    expect((await s.player(s.a1.id)).name).toBe("Anna");

    await s.requestFrom(s.a1, s.b1);
    expect(await s.t.mutation(api.admin.movePlayer, { ...args, playerId: s.a1.id, familyId: s.c1.familyId })).toEqual({
      ok: false,
      reason: "player_busy",
    });
    expect(await s.t.mutation(api.admin.movePlayer, { ...args, playerId: s.b2.id, familyId: s.c1.familyId })).toEqual({ ok: true });
    expect((await s.player(s.b2.id)).familyId).toBe(s.c1.familyId);
  });

  test("gone / reactivate move the hat; delete frees the name and ends the open encounter", async () => {
    const s = await running();
    const e = await s.play(s.a1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: true });
    expect((await s.game()).hatHolderId).toBe(s.a1.id);

    await s.t.mutation(api.admin.setPlayerStatus, { adminToken: s.adminToken, playerId: s.a1.id, status: "gone" });
    expect((await s.game()).hatHolderId).toBe(s.b1.id);
    await s.t.mutation(api.admin.setPlayerStatus, { adminToken: s.adminToken, playerId: s.a1.id, status: "active" });
    expect((await s.player(s.a1.id)).status).toBe("active");
    expect((await s.game()).hatHolderId).toBe(s.b1.id); // equal points: B1 keeps it

    const open = await s.play(s.b2, s.c1);
    expect(await s.t.mutation(api.admin.deletePlayer, { adminToken: s.adminToken, playerId: s.c1.id })).toEqual({ ok: true });
    expect((await s.encounter(open)).state).toBe("ABORTED");
    expect((await s.player(s.b2.id)).openEncounterId).toBeUndefined();
    expect(await s.t.query(api.players.me, { sessionToken: s.c1.token })).toBeNull();
    // Name is free again.
    expect((await s.addTo(2, "C1")).name).toBe("C1");
  });
});

describe("points correction (FR-49)", () => {
  test("player and/or family ± with a note; ledger stays consistent; no feed event", async () => {
    const s = await running();
    const feedBefore = (await s.feed()).length;
    expect(
      await s.t.mutation(api.admin.correctPoints, {
        adminToken: s.adminToken,
        playerId: s.b1.id,
        playerDelta: 5,
        familyId: s.c1.familyId,
        familyDelta: -2,
        note: "Bonus Kostüm",
      }),
    ).toEqual({ ok: true });
    expect((await s.player(s.b1.id)).points).toBe(5);
    expect((await s.family(s.c1.familyId)).points).toBe(-2);
    expect((await s.family(s.c1.familyId)).duelUnlocked).toBe(true); // FR-15: any change unlocks
    expect((await s.feed()).filter((f) => f.type !== "hat_changed")).toHaveLength(feedBefore);
    expect(await s.t.mutation(api.admin.correctPoints, { adminToken: s.adminToken, playerId: s.b1.id, playerDelta: 1, note: " " })).toEqual({
      ok: false,
      reason: "note_required",
    });
    await expectLedgerMatchesTotals(s);
  });
});

describe("families (FR-50, FR-11)", () => {
  test("count changes in the lobby and keeps players, names and colors", async () => {
    const s = await setup(0);
    expect(await s.t.mutation(api.admin.setFamilyCount, { adminToken: s.adminToken, count: 6 })).toEqual({ ok: true });
    expect((await s.families()).map((f) => f.name)).toEqual([
      "Familie Blau", "Familie Gelb", "Familie Pink", "Familie Orange", "Familie Violett", "Familie Türkis",
    ]);
    expect((await s.game()).familienrundeTable).toEqual([50, 40, 30, 20, 10, 0]);
    expect(await s.t.mutation(api.admin.setFamilyCount, { adminToken: s.adminToken, count: 7 })).toMatchObject({ ok: false });

    const setCount = (count: number) => s.t.mutation(api.admin.setFamilyCount, { adminToken: s.adminToken, count });
    const first = await s.addTo(0, "Erste");
    const last = await s.addTo(5, "Letzte");
    expect(await setCount(5)).toEqual({ ok: false, reason: "family_not_empty" });
    expect(await s.families()).toHaveLength(6);

    await s.t.mutation(api.admin.movePlayer, { adminToken: s.adminToken, playerId: last.id, familyId: first.familyId });
    await s.t.mutation(api.families.setColor, { adminToken: s.adminToken, familyId: first.familyId, colorKey: "weiss" });
    expect(await setCount(4)).toEqual({ ok: true });
    expect(await setCount(5)).toEqual({ ok: true });
    const families = await s.families();
    expect(families[0]._id).toBe(first.familyId);
    // Blau is free again, so the new family gets it.
    expect(families.map((f) => f.colorKey)).toEqual(["weiss", "gelb", "pink", "orange", "blau"]);
    expect(families.map((f) => f.slot)).toEqual([0, 1, 2, 3, 4]);
    expect(await s.game()).toMatchObject({ familyCount: 5, familienrundeTable: [40, 30, 20, 10, 0] });

    await s.setPhase("RUNNING");
    expect(await setCount(6)).toEqual({ ok: false, reason: "families_fixed" });
  });

  test("color: free color, swap, default name follows, survives reset", async () => {
    const s = await setup(0);
    const [blau, gelb] = await s.families();
    const setColor = (familyId: typeof blau._id, colorKey: string) =>
      s.t.mutation(api.families.setColor, { adminToken: s.adminToken, familyId, colorKey });
    const look = async () => (await s.families()).slice(0, 2).map((f) => [f.name, f.colorKey]);

    expect(await setColor(blau._id, "weiss")).toEqual({ ok: true });
    expect(await look()).toEqual([["Familie Weiss", "weiss"], ["Familie Gelb", "gelb"]]);

    await s.t.mutation(api.families.renameByAdmin, { adminToken: s.adminToken, familyId: gelb._id, name: "Die Elche" });
    expect(await setColor(gelb._id, "weiss")).toEqual({ ok: true });
    expect(await look()).toEqual([["Familie Gelb", "gelb"], ["Die Elche", "weiss"]]);

    expect(await setColor(blau._id, "rot")).toEqual({ ok: false, reason: "invalid_color" });
    expect(await setColor(blau._id, "#c8102e")).toEqual({ ok: false, reason: "reserved_color" });
    await expect(
      s.t.mutation(api.families.setColor, { adminToken: "wrong", familyId: blau._id, colorKey: "pink" }),
    ).rejects.toThrow();

    await s.t.mutation(api.game.reset, { adminToken: s.adminToken, confirm: "RESET" });
    expect(await look()).toEqual([["Familie Gelb", "gelb"], ["Familie Weiss", "weiss"]]);
  });

  test("custom hex color: normalized, named, swapped, unique default names", async () => {
    const s = await setup(0);
    const [blau, gelb] = await s.families();
    const setColor = (familyId: typeof blau._id, colorKey: string) =>
      s.t.mutation(api.families.setColor, { adminToken: s.adminToken, familyId, colorKey });
    const look = async () => (await s.families()).slice(0, 2).map((f) => [f.name, f.colorKey]);

    expect(await setColor(gelb._id, " 3a5fe0 ")).toEqual({ ok: true });
    expect(await look()).toEqual([["Familie Blau", "blau"], ["Familie Blau 2", "#3A5FE0"]]);
    expect(await setColor(blau._id, "#3A5FE0")).toEqual({ ok: true });
    expect((await look()).map(([, color]) => color)).toEqual(["#3A5FE0", "blau"]);
    // A palette value typed as hex is stored as the palette color.
    expect(await setColor(gelb._id, "#f2c230")).toEqual({ ok: true });
    expect(await look()).toEqual([["Familie Blau", "#3A5FE0"], ["Familie Gelb", "gelb"]]);
    // Growing doesn't hand out a second blue.
    await s.t.mutation(api.admin.setFamilyCount, { adminToken: s.adminToken, count: 5 });
    expect((await s.families())[4].colorKey).toBe("violett");
  });

  test("color rules: red and green are reserved, every palette color is valid", () => {
    for (const hex of ["#C8102E", "#FF0000", "#1F8A4C", "#00FF00", "#12372A"]) {
      expect(parseColor(hex)).toEqual({ ok: false, reason: "reserved_color" });
    }
    for (const bad of ["", "#FFF", "#12345G", "1234567"]) expect(parseColor(bad)).toEqual({ ok: false, reason: "invalid_color" });
    for (const c of FAMILY_COLORS) {
      expect(parseColor(c.hex)).toEqual({ ok: true, key: c.key });
      // One step off the palette value: still allowed and named the same.
      const near = `#${(parseInt(c.hex.slice(1), 16) + 1).toString(16).toUpperCase().padStart(6, "0")}`;
      expect(parseColor(near)).toEqual({ ok: true, key: near });
      expect(colorByKey(near).name).toBe(c.name);
    }
    expect(colorByKey("#FFEE88").fg).toBe("#12372A");
    expect(colorByKey("#102060").fg).toBe("#FFFFFF");
  });

  test("admin rename creates a feed event", async () => {
    const s = await setup(0);
    const blau = (await s.families())[0];
    await s.t.mutation(api.families.renameByAdmin, { adminToken: s.adminToken, familyId: blau._id, name: "Die Elche" });
    expect((await s.feed()).map((f) => f.text)).toEqual(["Familie Blau heisst jetzt «Die Elche»."]);
  });
});

describe("encounters (FR-51)", () => {
  test("resolve sets results like the players would, or aborts", async () => {
    const s = await running();
    const green = await s.play(s.a1, s.b1);
    expect(await s.t.mutation(api.encounters.adminResolve, { adminToken: s.adminToken, encounterId: green, outcome: "challenger_won" })).toEqual({
      ok: false,
      reason: "wrong_color",
    });
    expect(await s.t.mutation(api.encounters.adminResolve, { adminToken: s.adminToken, encounterId: green, outcome: "success" })).toEqual({ ok: true });
    expect((await s.player(s.a1.id)).points).toBeGreaterThan(0);

    const pending = await s.requestFrom(s.b2, s.c1);
    expect(await s.t.mutation(api.encounters.adminResolve, { adminToken: s.adminToken, encounterId: pending, outcome: "abort" })).toEqual({ ok: true });
    expect((await s.encounter(pending)).state).toBe("ABORTED");

    // Red: target wins.
    // Pink gets points through the ledger, which also unlocks duels for it.
    await s.t.mutation(api.admin.correctPoints, { adminToken: s.adminToken, familyId: s.c1.familyId, familyDelta: 50, note: "Test" });
    const red = await s.play(s.b2, s.c1, "red");
    await s.t.mutation(api.encounters.adminResolve, { adminToken: s.adminToken, encounterId: red, outcome: "target_won" });
    expect(await s.encounter(red)).toMatchObject({ winnerId: s.c1.id, loserId: s.b2.id });
    await expectLedgerMatchesTotals(s);
  });

  test("void reverses the points and the encounter no longer counts as played", async () => {
    const s = await running();
    const e = await s.play(s.a1, s.b1);
    await s.t.mutation(api.encounters.greenResult, { sessionToken: s.a1.token, encounterId: e, success: true });
    expect(await s.t.mutation(api.encounters.adminVoid, { adminToken: s.adminToken, encounterId: e })).toEqual({ ok: true });
    expect(await s.t.mutation(api.encounters.adminVoid, { adminToken: s.adminToken, encounterId: e })).toEqual({ ok: false, reason: "already_done" });

    expect((await s.player(s.a1.id)).points).toBe(0);
    expect((await s.family(s.b1.familyId)).points).toBe(0);
    expect((await s.family(s.b1.familyId)).duelUnlocked).toBe(true); // never resets (FR-15)
    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    expect(list!.families.flatMap((f) => f.members).find((m) => m.name === "B1")!.state).toBe("available");
    const rows = await s.t.query(api.encounters.adminList, { adminToken: s.adminToken });
    expect(rows[0]).toMatchObject({ challengerName: "A1", targetName: "B1", state: "COMPLETED", voided: true });
    await expectLedgerMatchesTotals(s);
  });
});

describe("feed, export, seed (FR-52, FR-55, FR-56)", () => {
  test("hide / unhide a feed event", async () => {
    const s = await running();
    const [event] = await s.t.query(api.admin.feed, { adminToken: s.adminToken });
    await s.t.mutation(api.admin.setFeedHidden, { adminToken: s.adminToken, feedId: event.feedId, hidden: true });
    expect((await s.t.query(api.tv.state, {})).feed.map((f) => f.feedId)).not.toContain(event.feedId);
    expect((await s.t.query(api.admin.feed, { adminToken: s.adminToken }))[0].hidden).toBe(true);
  });

  test("export contains the game but no session tokens", async () => {
    const s = await running();
    const data = await s.t.query(api.backup.exportAll, { adminToken: s.adminToken });
    expect(data.players).toHaveLength(4);
    expect(data.paeckli).toHaveLength(12);
    expect(data.game?.phase).toBe("RUNNING");
    expect(Object.keys(data)).not.toContain("sessions");
    const sessionTokens = await s.t.run(async (ctx) => (await ctx.db.query("sessions").collect()).map((x) => x.token));
    const json = JSON.stringify(data);
    expect(sessionTokens.some((t) => json.includes(t))).toBe(false);
  });

  test("seed creates balanced test players with unique names", async () => {
    const s = await setup(0);
    await s.addTo(0, "Test 1");
    expect(await s.t.mutation(api.testing.seedPlayers, { adminToken: s.adminToken, count: 11 })).toEqual({ ok: true, created: 11 });
    const players = await s.players();
    expect(players).toHaveLength(12);
    expect(new Set(players.map((p) => p.nameLower)).size).toBe(12);
    const sizes = new Map<string, number>();
    for (const p of players) sizes.set(p.familyId, (sizes.get(p.familyId) ?? 0) + 1);
    expect([...sizes.values()]).toEqual([3, 3, 3, 3]);
  });
});
