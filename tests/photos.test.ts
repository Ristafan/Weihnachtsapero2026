import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

async function withPlayers() {
  const s = await setup(0);
  const a1 = await s.addTo(0, "A1");
  const b1 = await s.addTo(1, "B1");
  /** Stores a fake upload, like the client's POST to the upload URL. */
  const upload = (type = "image/jpeg", bytes = 2000) =>
    s.t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));
  const fileExists = (id: Id<"_storage">) => s.t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);
  return { ...s, a1, b1, upload, fileExists };
}

describe("profile photos (FR-57)", () => {
  test("a player sets, replaces and removes their photo; old files are deleted", async () => {
    const s = await withPlayers();
    expect(await s.t.mutation(api.photos.generateUploadUrl, { sessionToken: s.a1.token })).toMatchObject({ ok: true });

    const first = await s.upload();
    expect(await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: first })).toEqual({ ok: true });
    const me = await s.t.query(api.players.me, { sessionToken: s.a1.token });
    expect(me!.photoUrl).toEqual(expect.any(String));
    expect(me!.members.find((m) => m.name === "A1")!.photoUrl).toEqual(expect.any(String));

    const second = await s.upload("image/png");
    await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: second });
    expect(await s.fileExists(first)).toBe(false);
    expect(await s.fileExists(second)).toBe(true);

    expect(await s.t.mutation(api.photos.removeMine, { sessionToken: s.a1.token })).toEqual({ ok: true });
    expect(await s.fileExists(second)).toBe(false);
    expect((await s.t.query(api.players.me, { sessionToken: s.a1.token }))!.photoUrl).toBeNull();
    expect(await s.t.mutation(api.photos.removeMine, { sessionToken: s.a1.token })).toEqual({ ok: false, reason: "already_done" });
  });

  test("cutouts (FR-57a) are marked with #cutout; a later round photo isn't", async () => {
    const s = await withPlayers();
    const photoUrl = async () => (await s.t.query(api.players.me, { sessionToken: s.a1.token }))!.photoUrl!;

    await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: await s.upload("image/png"), cutout: true });
    expect(await photoUrl()).toMatch(/#cutout$/);
    expect((await s.player(s.a1.id)).photoCutout).toBe(true);

    await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: await s.upload() });
    expect(await photoUrl()).not.toMatch(/#cutout/);

    await s.t.mutation(api.photos.adminSet, { adminToken: s.adminToken, playerId: s.a1.id, storageId: await s.upload("image/png"), cutout: true });
    expect(await photoUrl()).toMatch(/#cutout$/);
    await s.t.mutation(api.photos.removeMine, { sessionToken: s.a1.token });
    expect((await s.player(s.a1.id)).photoCutout).toBeUndefined();
  });

  test("non-images and oversized files are refused and deleted", async () => {
    const s = await withPlayers();
    const pdf = await s.upload("application/pdf");
    expect(await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: pdf })).toEqual({
      ok: false,
      reason: "photo_invalid",
    });
    expect(await s.fileExists(pdf)).toBe(false);

    const huge = await s.upload("image/jpeg", 500_000);
    expect(await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: huge })).toMatchObject({ ok: false });
    expect(await s.fileExists(huge)).toBe(false);
    expect((await s.player(s.a1.id)).photoId).toBeUndefined();
  });

  test("only logged-in players and the admin can upload", async () => {
    const s = await withPlayers();
    await expect(s.t.mutation(api.photos.generateUploadUrl, { sessionToken: "nope" })).rejects.toThrow();
    await expect(s.t.mutation(api.photos.adminGenerateUploadUrl, { adminToken: "nope" })).rejects.toThrow();
  });

  test("the admin can set and remove any player's photo", async () => {
    const s = await withPlayers();
    const file = await s.upload();
    expect(await s.t.mutation(api.photos.adminSet, { adminToken: s.adminToken, playerId: s.b1.id, storageId: file })).toEqual({ ok: true });
    const { players } = await s.t.query(api.admin.players, { adminToken: s.adminToken });
    expect(players.find((p) => p.name === "B1")!.photoUrl).toEqual(expect.any(String));

    expect(await s.t.mutation(api.photos.adminRemove, { adminToken: s.adminToken, playerId: s.b1.id })).toEqual({ ok: true });
    expect(await s.fileExists(file)).toBe(false);
  });

  test("photos reach every screen: challenge list, encounter, TV", async () => {
    const s = await withPlayers();
    await s.seedPaeckli(6, 0);
    await s.t.mutation(api.photos.setMine, { sessionToken: s.b1.token, storageId: await s.upload() });

    const list = await s.t.query(api.challenge.list, { sessionToken: s.a1.token });
    expect(list!.families.flatMap((f) => f.members).find((m) => m.name === "B1")!.photoUrl).toEqual(expect.any(String));

    const lobby = await s.t.query(api.tv.state, {});
    expect(lobby.lobbyFamilies!.flatMap((f) => f.members).find((m) => m.name === "B1")!.photoUrl).toEqual(expect.any(String));

    await s.t.mutation(api.game.start, { adminToken: s.adminToken });
    await s.requestFrom(s.a1, s.b1);
    const mine = await s.t.query(api.encounters.mine, { sessionToken: s.a1.token });
    expect(mine!.open!.other.photoUrl).toEqual(expect.any(String));
    const tv = await s.t.query(api.tv.state, {});
    expect(tv.familyRanking.flatMap((f) => f.members).some((m) => m.photoUrl)).toBe(true);
  });

  test("privacy: deleting a player or resetting the game deletes the photos", async () => {
    const s = await withPlayers();
    const a = await s.upload();
    const b = await s.upload();
    await s.t.mutation(api.photos.setMine, { sessionToken: s.a1.token, storageId: a });
    await s.t.mutation(api.photos.setMine, { sessionToken: s.b1.token, storageId: b });

    await s.t.mutation(api.admin.deletePlayer, { adminToken: s.adminToken, playerId: s.a1.id });
    expect(await s.fileExists(a)).toBe(false);

    await s.t.mutation(api.game.reset, { adminToken: s.adminToken, confirm: "RESET" });
    expect(await s.fileExists(b)).toBe(false);
  });
});

describe("Päckli photos", () => {
  test("only the two players of an ACTIVE encounter get the URL; import keeps it; replacing deletes the old file", async () => {
    const s = await withPlayers();
    await s.t.run(async (ctx) => {
      await ctx.db.insert("paeckli", {
        key: "jahr-1",
        color: "green",
        topic: "Jahr",
        value: 2,
        title: "Welches Jahr?",
        instructions: "Schätzt das Jahr.",
        requiresAnswer: false,
        enabled: true,
        useCount: 0,
      });
    });
    const paeckliId = (await s.t.run((ctx) => ctx.db.query("paeckli").first()))!._id;
    const first = await s.upload();
    expect(await s.t.mutation(api.paeckli.setPhoto, { adminToken: s.adminToken, paeckliId, storageId: first })).toEqual({ ok: true });

    // A re-import of the JSON doesn't drop the photo.
    await s.t.mutation(api.paeckli.importJson, {
      adminToken: s.adminToken,
      paeckli: [{ id: "jahr-1", color: "green", topic: "Jahr", value: 2, title: "Welches Jahr?", instructions: "Neu." }],
    });
    expect((await s.t.query(api.paeckli.list, { adminToken: s.adminToken }))[0].photoUrl).toEqual(expect.any(String));

    await s.setPhase("RUNNING");
    const offer = await s.t.mutation(api.challenge.createOffer, { sessionToken: s.a1.token, targetId: s.b1.id });
    expect(JSON.stringify(offer)).not.toContain("http");
    const encounterId = await s.requestFrom(s.a1, s.b1);
    const pending = await s.t.query(api.encounters.mine, { sessionToken: s.b1.token });
    expect(JSON.stringify(pending!.open)).not.toContain("http");
    expect(JSON.stringify(await s.t.query(api.tv.state, {}))).not.toContain("api/storage");

    await s.t.mutation(api.encounters.accept, { sessionToken: s.b1.token, encounterId });
    for (const token of [s.a1.token, s.b1.token]) {
      const open = (await s.t.query(api.encounters.mine, { sessionToken: token }))!.open;
      expect(open?.state === "ACTIVE" && open.paeckli.photoUrl).toEqual(expect.any(String));
    }

    const second = await s.upload("image/png");
    await s.t.mutation(api.paeckli.setPhoto, { adminToken: s.adminToken, paeckliId, storageId: second });
    expect(await s.fileExists(first)).toBe(false);
    expect(await s.t.mutation(api.paeckli.removePhoto, { adminToken: s.adminToken, paeckliId })).toEqual({ ok: true });
    expect(await s.fileExists(second)).toBe(false);
  });
});
