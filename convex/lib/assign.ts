import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { listFamilies } from "./game";

export type AgeGroup = Doc<"players">["ageGroup"];

export type FamilyStats = {
  familyId: Id<"families">;
  /** Active players in this family. */
  active: number;
  /** Active players of the registrant's age group in this family. */
  activeInAgeGroup: number;
};

/** Upper bound for per-family reads; the party has ~25–35 players in total. */
const MAX_PLAYERS_PER_FAMILY = 500;

/**
 * FR-8 family assignment, pure so it can be unit-tested:
 * 1. fewest active players,
 * 2. tie → fewest active players of the registrant's age group,
 * 3. tie → random (`rng` returns a number in [0, 1)).
 */
export function pickFamily(stats: FamilyStats[], rng: () => number = Math.random): Id<"families"> {
  if (stats.length === 0) throw new Error("pickFamily: no families");
  const minActive = Math.min(...stats.map((s) => s.active));
  const bySize = stats.filter((s) => s.active === minActive);
  const minAge = Math.min(...bySize.map((s) => s.activeInAgeGroup));
  const candidates = bySize.filter((s) => s.activeInAgeGroup === minAge);
  const index = Math.min(Math.floor(rng() * candidates.length), candidates.length - 1);
  return candidates[index].familyId;
}

/**
 * Reads the active players of every family. Running this inside the
 * registering mutation puts those rows in its read set, so two concurrent
 * registrations conflict and Convex retries one with the fresh counts (§6.1).
 */
export async function familyStats(ctx: QueryCtx, ageGroup: AgeGroup): Promise<FamilyStats[]> {
  const families = await listFamilies(ctx);
  const stats: FamilyStats[] = [];
  for (const family of families) {
    const members = await ctx.db
      .query("players")
      .withIndex("by_family_status", (q) => q.eq("familyId", family._id).eq("status", "active"))
      .take(MAX_PLAYERS_PER_FAMILY);
    stats.push({
      familyId: family._id,
      active: members.length,
      activeInAgeGroup: members.filter((m) => m.ageGroup === ageGroup).length,
    });
  }
  return stats;
}

export async function assignFamily(ctx: QueryCtx, ageGroup: AgeGroup): Promise<Id<"families">> {
  return pickFamily(await familyStats(ctx, ageGroup));
}
