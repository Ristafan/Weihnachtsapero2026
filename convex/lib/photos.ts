// Optional profile photos (FR-57). Files live in Convex storage; a player
// references at most one. Replacing, removing, deleting the player and the
// game reset all delete the file, so no orphaned photos stay behind.

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/** Clients upload a 320×320 JPEG of ~30 KB; this leaves room but stops abuse. */
export const MAX_PHOTO_BYTES = 400_000;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Checks an uploaded file; deletes it if it isn't an acceptable image. */
export async function acceptUpload(ctx: MutationCtx, storageId: Id<"_storage">): Promise<boolean> {
  const meta = await ctx.db.system.get("_storage", storageId);
  if (!meta) return false;
  const ok = meta.size > 0 && meta.size <= MAX_PHOTO_BYTES && ALLOWED_TYPES.has(meta.contentType ?? "");
  if (!ok) await ctx.storage.delete(storageId);
  return ok;
}

/** Sets (or clears, with `undefined`) a player's photo and deletes the previous file. */
export async function replacePhoto(ctx: MutationCtx, player: Doc<"players">, storageId: Id<"_storage"> | undefined) {
  if (player.photoId && player.photoId !== storageId) {
    // The file may already be gone (e.g. deleted in the dashboard); that's fine.
    if (await ctx.db.system.get("_storage", player.photoId)) await ctx.storage.delete(player.photoId);
  }
  await ctx.db.patch("players", player._id, { photoId: storageId });
}

/** Serving URL for a player's photo, or null. */
export async function photoUrlOf(ctx: QueryCtx, player: Pick<Doc<"players">, "photoId"> | null | undefined): Promise<string | null> {
  if (!player?.photoId) return null;
  return await ctx.storage.getUrl(player.photoId);
}
