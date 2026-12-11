// FR-45: the finale reveal on the TV, stepped by the admin. One list of
// stages, used by the TV query (what to show) and by `game.finaleStep`
// (where to stop), so both always agree.

import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { rank } from "./ranking";

export type FinaleStage =
  | { kind: "intro" }
  /** The last `revealed` families are shown. 2nd and 1st come together. */
  | { kind: "families"; revealed: number }
  /** Podium: places `fromPlace`..3 are shown. 3rd, then 2nd, then 1st, one step each. */
  | { kind: "players"; fromPlace: number }
  | { kind: "thanks" }
  /** Final screen: the analytics (points over time, counts). */
  | { kind: "analytics" };

export const PODIUM_PLACES = 3;

/** Top 3 places of active players with points (ties share a place, FR-33). */
export function podium<T extends { name: string; points: number }>(active: T[]) {
  return rank(active.filter((p) => p.points > 0)).filter((p) => p.place <= PODIUM_PLACES);
}

/** FR-59: true once the TV shows the last finale screen (analytics). */
export async function finaleAtAnalytics(ctx: QueryCtx, game: Doc<"game"> | null): Promise<boolean> {
  if (game?.phase !== "FINISHED") return false;
  const active = await ctx.db
    .query("players")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .take(1000);
  const families = await ctx.db.query("families").take(20);
  const stages = finaleStages(families.length, podium(active).map((p) => p.place));
  return stages[Math.min(game.finaleStep, stages.length - 1)]?.kind === "analytics";
}

export function finaleStages(familyCount: number, podiumPlaces: number[]): FinaleStage[] {
  const stages: FinaleStage[] = [{ kind: "intro" }];
  // Last … 3rd one by one; then 2nd and 1st at the same time.
  for (let n = 1; n <= familyCount - 2; n++) stages.push({ kind: "families", revealed: n });
  if (familyCount > 0) stages.push({ kind: "families", revealed: familyCount });
  // One step per podium place, worst first (with ties, e.g. 1, 1, 3 → 3, then 1).
  for (const place of [...new Set(podiumPlaces)].sort((a, b) => b - a)) stages.push({ kind: "players", fromPlace: place });
  stages.push({ kind: "thanks" }, { kind: "analytics" });
  return stages;
}
