import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { pickFamily, type FamilyStats } from "../convex/lib/assign";
import { type AgeGroup, setup } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs();
});

const fam = (n: number) => `fam${n}` as Id<"families">;
const stats = (rows: [number, number][]): FamilyStats[] =>
  rows.map(([active, activeInAgeGroup], i) => ({ familyId: fam(i), active, activeInAgeGroup }));

describe("pickFamily (FR-8, pure)", () => {
  test("1. picks the family with the fewest active players", () => {
    expect(pickFamily(stats([[3, 0], [2, 2], [3, 0], [3, 0]]))).toBe(fam(1));
  });

  test("2. on a size tie, picks the fewest of the registrant's age group", () => {
    expect(pickFamily(stats([[2, 1], [2, 0], [3, 0], [2, 2]]))).toBe(fam(1));
  });

  test("age group never outranks size", () => {
    expect(pickFamily(stats([[1, 1], [2, 0]]))).toBe(fam(0));
  });

  test("3. on a full tie, picks at random among the tied families only", () => {
    const tied = stats([[1, 0], [2, 0], [1, 0], [1, 1]]); // candidates: fam0, fam2
    expect(pickFamily(tied, () => 0)).toBe(fam(0));
    expect(pickFamily(tied, () => 0.49)).toBe(fam(0));
    expect(pickFamily(tied, () => 0.5)).toBe(fam(2));
    expect(pickFamily(tied, () => 0.9999)).toBe(fam(2));
  });

  test("rng returning exactly 1 cannot index past the end", () => {
    expect(pickFamily(stats([[0, 0], [0, 0]]), () => 1)).toBe(fam(1));
  });

  test("throws without families", () => {
    expect(() => pickFamily([])).toThrow();
  });
});

function sizesOf(players: { familyId: string; status: string }[]) {
  const sizes = new Map<string, number>();
  for (const p of players) {
    if (p.status === "active") sizes.set(p.familyId, (sizes.get(p.familyId) ?? 0) + 1);
  }
  return sizes;
}

describe("registration assignment (FR-8, convex-test)", () => {
  test("creates 4 default families on first use", async () => {
    const { families } = await setup(0);
    const rows = await families();
    expect(rows.map((f) => f.name)).toEqual([
      "Familie Blau",
      "Familie Gelb",
      "Familie Pink",
      "Familie Orange",
    ]);
    expect(rows.every((f) => f.points === 0 && !f.duelUnlocked)).toBe(true);
  });

  test("acceptance 1: 8 mixed players → balanced sizes and age groups spread", async () => {
    // Repeat because tie-breaks are random; the outcome must hold every time.
    for (let run = 0; run < 10; run++) {
      const { register, players, families } = await setup(8);
      const ages: AgeGroup[] = ["u30", "50plus", "u30", "50plus", "u30", "50plus", "u30", "50plus"];
      for (const [i, age] of ages.entries()) {
        await register(`Gast${i}`, age);
        // Sizes never differ by more than one at any point.
        const sizes = [...sizesOf(await players()).values()];
        const all = [...sizes, ...Array(4 - sizes.length).fill(0)];
        expect(Math.max(...all) - Math.min(...all)).toBeLessThanOrEqual(1);
      }
      const rows = await players();
      for (const family of await families()) {
        const members = rows.filter((p) => p.familyId === family._id);
        expect(members).toHaveLength(2);
        expect(members.map((m) => m.ageGroup).sort()).toEqual(["50plus", "u30"]);
      }
    }
  });

  test("a full round fills every family before any gets a second member", async () => {
    const { register, players } = await setup(12);
    for (let i = 0; i < 12; i++) await register(`P${i}`, "30-49");
    expect([...sizesOf(await players()).values()]).toEqual([3, 3, 3, 3]);
  });

  test("gone players don't count as active", async () => {
    const { t, register, players } = await setup(5);
    for (let i = 0; i < 4; i++) await register(`P${i}`, "u30");
    const gone = (await players())[0];
    await t.run((ctx) => ctx.db.patch("players", gone._id, { status: "gone" }));
    const fifth = await register("Spaet", "u30");
    expect(fifth.family.familyId).toBe(gone.familyId);
  });

  test("simultaneous registrations stay balanced", async () => {
    const { t, cardTokens, players } = await setup(16);
    const results = await Promise.all(
      cardTokens.map((cardToken, i) =>
        t.mutation(api.players.register, {
          cardToken,
          name: `Parallel${i}`,
          ageGroup: i % 2 ? "u30" : "50plus",
          privacyAccepted: true,
        }),
      ),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect([...sizesOf(await players()).values()]).toEqual([4, 4, 4, 4]);
  });

  test("admin family override bypasses the algorithm (FR-48)", async () => {
    const { t, adminToken, families, register } = await setup(4);
    const target = (await families())[2];
    for (let i = 0; i < 4; i++) await register(`P${i}`, "u30");
    const added = await t.mutation(api.admin.addPlayer, {
      adminToken,
      name: "Extra",
      ageGroup: "u30",
      familyId: target._id,
    });
    expect(added.ok && added.family.familyId).toBe(target._id);
  });
});
