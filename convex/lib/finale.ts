// FR-45: the finale reveal on the TV, stepped by the admin. One list of
// stages, used by the TV query (what to show) and by `game.finaleStep`
// (where to stop), so both always agree.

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
