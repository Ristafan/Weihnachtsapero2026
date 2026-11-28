import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { addFeed } from "./feed";
import { ensureGame } from "./game";

const MAX_PLAYERS = 1000;

/** Highest points first (must be > 0), alphabetical within a tie. */
export function hatCandidate(active: Doc<"players">[]): Doc<"players"> | null {
  const sorted = active
    .filter((p) => p.points > 0)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "de-CH"));
  return sorted[0] ?? null;
}

/**
 * FR-36 / §6.7. The holder changes only when someone strictly exceeds them,
 * or when the holder is no longer active. Call after every points or status change.
 */
export async function updateHat(ctx: MutationCtx): Promise<void> {
  const game = await ensureGame(ctx);
  const active = await ctx.db
    .query("players")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .take(MAX_PLAYERS);
  const best = hatCandidate(active);
  const holder = game.hatHolderId ? active.find((p) => p._id === game.hatHolderId) : undefined;

  let next: Doc<"players"> | null;
  if (!holder) next = best;
  else if (best && best._id !== holder._id && best.points > holder.points) next = best;
  else return; // the holder keeps the hat

  if ((next?._id ?? undefined) === game.hatHolderId) return;
  await ctx.db.patch("game", game._id, {
    hatHolderId: next?._id,
    hatChangedAt: next ? Date.now() : game.hatChangedAt,
  });
  if (next) {
    await addFeed(ctx, {
      type: "hat_changed",
      text: `Die Weihnachtsmütze wandert zu ${next.name}.`,
      familyIds: [next.familyId],
      playerIds: [next._id],
    });
  }
}
