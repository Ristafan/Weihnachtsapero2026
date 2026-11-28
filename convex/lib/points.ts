// The ONLY code that changes points (CLAUDE.md): ledger rows + cached totals
// + duel unlock + hat update, all in the caller's transaction.

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { updateHat } from "./hat";

export type PointsEntry =
  | { playerId: Id<"players">; delta: number }
  | { familyId: Id<"families">; delta: number };

export async function addPoints(
  ctx: MutationCtx,
  entries: PointsEntry[],
  reason: Doc<"ledger">["reason"],
  refId?: string,
  note?: string,
): Promise<void> {
  for (const entry of entries) {
    if (!Number.isInteger(entry.delta)) throw new Error(`Points must be integers: ${entry.delta}`);
    if (entry.delta === 0) continue;

    if ("playerId" in entry) {
      const player = await ctx.db.get("players", entry.playerId);
      if (!player) throw new Error(`Player ${entry.playerId} missing`);
      await ctx.db.insert("ledger", { playerId: entry.playerId, delta: entry.delta, reason, refId, note });
      await ctx.db.patch("players", player._id, { points: player.points + entry.delta });
    } else {
      const family = await ctx.db.get("families", entry.familyId);
      if (!family) throw new Error(`Family ${entry.familyId} missing`);
      await ctx.db.insert("ledger", { familyId: entry.familyId, delta: entry.delta, reason, refId, note });
      // FR-15: the first change of a family's points unlocks duels for good.
      await ctx.db.patch("families", family._id, { points: family.points + entry.delta, duelUnlocked: true });
    }
  }
  await updateHat(ctx);
}
