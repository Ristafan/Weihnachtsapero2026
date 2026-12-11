import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { CARD_TOKEN_LENGTH, SESSION_TOKEN_LENGTH, newCardToken, newSessionToken } from "../convex/lib/tokens";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("tokens", () => {
  test("URL-safe and of the right length", () => {
    expect(newCardToken()).toMatch(new RegExp(`^[A-Za-z0-9_-]{${CARD_TOKEN_LENGTH}}$`));
    expect(newSessionToken()).toMatch(new RegExp(`^[A-Za-z0-9_-]{${SESSION_TOKEN_LENGTH}}$`));
    const many = new Set(Array.from({ length: 1000 }, newCardToken));
    expect(many.size).toBe(1000);
  });
});

describe("card generation (FR-1)", () => {
  test("generates unique 12-char tokens as a new batch, admin only", async () => {
    const { t, adminToken } = await setup(35);
    const first = await t.query(api.cards.listForPrint, { adminToken });
    expect(first.cards).toHaveLength(35);
    expect(new Set(first.cards.map((c) => c.token)).size).toBe(35);
    expect(first.cards.every((c) => c.token.length === 12)).toBe(true);

    const second = await t.mutation(api.cards.generate, { adminToken, count: 3 });
    expect(second).toMatchObject({ ok: true, batch: first.batch! + 1, count: 3 });
    expect((await t.query(api.cards.listForPrint, { adminToken })).cards).toHaveLength(3);

    await expect(t.mutation(api.cards.generate, { adminToken: "nope", count: 1 })).rejects.toThrow();
    expect(await t.mutation(api.cards.generate, { adminToken, count: 0 })).toMatchObject({ ok: false });
  });

  test("admin login rejects the wrong password", async () => {
    const { t } = await setup(0);
    expect(await t.mutation(api.admin.login, { password: "wrong" })).toEqual({
      ok: false,
      reason: "wrong_password",
    });
  });
});

describe("registration (FR-7, FR-10)", () => {
  test("returns a session and the family for the confirmation screen", async () => {
    const { t, register } = await setup(1);
    const result = await register("  Anna  ", "u30");
    expect(result.playerName).toBe("Anna");
    expect(result.family.name).toMatch(/^Familie /);
    const me = await t.query(api.players.me, { sessionToken: result.sessionToken });
    expect(me).toMatchObject({ name: "Anna", status: "active", points: 0, phase: "LOBBY" });
  });

  test("names are unique case-insensitively; deleted players free their name", async () => {
    const { t, cardTokens, register, players } = await setup(3);
    await register("Anna", "u30");
    expect(
      await t.mutation(api.players.register, { cardToken: cardTokens[1], name: "aNNA", ageGroup: "u30", privacyAccepted: true }),
    ).toEqual({ ok: false, reason: "name_taken" });

    const anna = (await players())[0];
    await t.run((ctx) => ctx.db.patch("players", anna._id, { status: "deleted" }));
    const again = await t.mutation(api.players.register, {
      cardToken: cardTokens[1],
      name: "anna",
      ageGroup: "u30",
      privacyAccepted: true,
    });
    expect(again.ok).toBe(true);
  });

  test("FR-3a: registering needs the accepted privacy notice, which is recorded", async () => {
    const { t, cardTokens } = await setup(2);
    expect(
      await t.mutation(api.players.register, { cardToken: cardTokens[0], name: "Ben", ageGroup: "u30", privacyAccepted: false }),
    ).toEqual({ ok: false, reason: "privacy_required" });
    expect(await t.run((ctx) => ctx.db.query("players").collect())).toHaveLength(0);
    const ok = await t.mutation(api.players.register, { cardToken: cardTokens[0], name: "Ben", ageGroup: "u30", privacyAccepted: true });
    expect(ok.ok).toBe(true);
    expect((await t.run((ctx) => ctx.db.query("players").first()))!.privacyAcceptedAt).toBeTypeOf("number");
  });

  test("rejects empty and too long names", async () => {
    const { t, cardTokens } = await setup(1);
    const cardToken = cardTokens[0];
    for (const name of ["", "   ", "x".repeat(21)]) {
      expect(await t.mutation(api.players.register, { cardToken, name, ageGroup: "u30", privacyAccepted: true })).toEqual({
        ok: false,
        reason: "invalid_name",
      });
    }
    const ok = await t.mutation(api.players.register, { cardToken, name: "x".repeat(20), ageGroup: "u30", privacyAccepted: true });
    expect(ok.ok).toBe(true);
  });

  test("a card can only be claimed once; unknown cards are refused", async () => {
    const { t, cardTokens, register } = await setup(1);
    await register("Anna", "u30");
    expect(
      await t.mutation(api.players.register, { cardToken: cardTokens[0], name: "Ben", ageGroup: "u30", privacyAccepted: true }),
    ).toEqual({ ok: false, reason: "card_claimed" });
    expect(
      await t.mutation(api.players.register, { cardToken: "doesNotExist", name: "Ben", ageGroup: "u30", privacyAccepted: true }),
    ).toEqual({ ok: false, reason: "card_unknown" });
  });

  test("registration is open in every phase except FINISHED", async () => {
    const { t, cardTokens } = await setup(5);
    const phases = ["LOBBY", "RUNNING", "COUNTDOWN", "FAMILIENRUNDE"] as const;
    for (const [i, phase] of phases.entries()) {
      await t.run(async (ctx) => {
        const game = (await ctx.db.query("game").first())!;
        await ctx.db.patch("game", game._id, { phase });
      });
      const r = await t.mutation(api.players.register, { cardToken: cardTokens[i], name: `P${i}`, ageGroup: "u30", privacyAccepted: true });
      expect(r.ok).toBe(true);
    }
    await t.run(async (ctx) => {
      const game = (await ctx.db.query("game").first())!;
      await ctx.db.patch("game", game._id, { phase: "FINISHED" });
    });
    expect(
      await t.mutation(api.players.register, { cardToken: cardTokens[4], name: "Late", ageGroup: "u30", privacyAccepted: true }),
    ).toEqual({ ok: false, reason: "registration_closed" });
    expect(await t.query(api.cards.status, { cardToken: cardTokens[4] })).toEqual({ kind: "closed" });
  });
});

describe("card status and session restore (FR-3, FR-4)", () => {
  test("unclaimed → claimed, restore, foreign card, rejoin", async () => {
    const { t, cardTokens, register, players } = await setup(2);
    const [annaCard, benCard] = cardTokens;

    expect(await t.query(api.cards.status, { cardToken: annaCard })).toEqual({ kind: "unclaimed" });
    expect(await t.query(api.cards.status, { cardToken: "unknownToken" })).toEqual({ kind: "unknown" });

    const anna = await register("Anna", "u30");
    const ben = await register("Ben", "50plus");

    // New device, no session → "Bist du Anna?"
    expect(await t.query(api.cards.status, { cardToken: annaCard })).toEqual({
      kind: "claimed_self_or_none",
      name: "Anna",
      gone: false,
      loggedIn: false,
    });
    const restored = await t.mutation(api.cards.restore, { cardToken: annaCard });
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.sessionToken).not.toBe(anna.sessionToken);
      expect((await t.query(api.players.me, { sessionToken: restored.sessionToken }))?.name).toBe("Anna");
    }

    // Ben's phone scans Anna's card → no account switch.
    expect(await t.query(api.cards.status, { cardToken: annaCard, sessionToken: ben.sessionToken })).toEqual({
      kind: "claimed_other",
      name: "Anna",
    });
    expect(await t.mutation(api.cards.restore, { cardToken: annaCard, sessionToken: ben.sessionToken })).toEqual({
      ok: false,
      reason: "foreign_card",
    });

    // Ben leaves, scans his card again → "Wieder dabei?" reactivates him.
    const benDoc = (await players()).find((p) => p.name === "Ben")!;
    await t.run((ctx) => ctx.db.patch("players", benDoc._id, { status: "gone" }));
    expect(await t.query(api.cards.status, { cardToken: benCard, sessionToken: ben.sessionToken })).toMatchObject({
      kind: "claimed_self_or_none",
      gone: true,
      loggedIn: true,
    });
    const rejoin = await t.mutation(api.cards.restore, { cardToken: benCard, sessionToken: ben.sessionToken });
    expect(rejoin).toEqual({ ok: true, sessionToken: ben.sessionToken, reactivated: true });
    expect((await players()).find((p) => p.name === "Ben")!.status).toBe("active");
  });

  test("admin-created players log in through the restore path (FR-6)", async () => {
    const { t, adminToken } = await setup(0);
    const added = await t.mutation(api.admin.addPlayer, { adminToken, name: "Oma", ageGroup: "50plus" });
    if (!added.ok) throw new Error(added.reason);
    expect(await t.query(api.cards.status, { cardToken: added.cardToken })).toMatchObject({
      kind: "claimed_self_or_none",
      name: "Oma",
    });
    const restored = await t.mutation(api.cards.restore, { cardToken: added.cardToken });
    expect(restored.ok).toBe(true);
    // Admin cards never show up on the print page.
    expect((await t.query(api.cards.listForPrint, { adminToken })).cards).toHaveLength(0);
  });

  test("player queries ignore invalid sessions", async () => {
    const { t } = await setup(0);
    expect(await t.query(api.players.me, { sessionToken: "garbage" })).toBeNull();
    expect(await t.query(api.players.me, {})).toBeNull();
  });
});
