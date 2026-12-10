import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireAdmin, requirePlayer } from "./lib/auth";
import { acceptUpload, replacePhoto } from "./lib/photos";

// FR-57: optional profile photo. Upload flow: generate an upload URL, POST
// the (client-resized) image there, then call set* with the returned id.

/** Player: a short-lived URL to upload one image to. */
export const generateUploadUrl = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    if (me.status !== "active") return { ok: false as const, reason: "self_inactive" as const };
    return { ok: true as const, uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/** Player: use the uploaded image as the own photo (replaces an old one). */
export const setMine = mutation({
  args: { sessionToken: v.string(), storageId: v.id("_storage"), cutout: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    if (!(await acceptUpload(ctx, args.storageId))) return { ok: false as const, reason: "photo_invalid" as const };
    await replacePhoto(ctx, me, args.storageId, args.cutout);
    return { ok: true as const };
  },
});

/** Player: back to the animal. */
export const removeMine = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    if (!me.photoId) return { ok: false as const, reason: "already_done" as const };
    await replacePhoto(ctx, me, undefined);
    return { ok: true as const };
  },
});

/** Admin: upload URL for setting any player's photo. */
export const adminGenerateUploadUrl = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    return { ok: true as const, uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/** Admin: set or replace a player's photo. */
export const adminSet = mutation({
  args: { adminToken: v.string(), playerId: v.id("players"), storageId: v.id("_storage"), cutout: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await ctx.db.get("players", args.playerId);
    if (!player || player.status === "deleted") {
      await ctx.storage.delete(args.storageId);
      return { ok: false as const, reason: "target_unknown" as const };
    }
    if (!(await acceptUpload(ctx, args.storageId))) return { ok: false as const, reason: "photo_invalid" as const };
    await replacePhoto(ctx, player, args.storageId, args.cutout);
    return { ok: true as const };
  },
});

/** Admin: remove a player's photo (e.g. moderation). */
export const adminRemove = mutation({
  args: { adminToken: v.string(), playerId: v.id("players") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const player = await ctx.db.get("players", args.playerId);
    if (!player?.photoId) return { ok: false as const, reason: "already_done" as const };
    await replacePhoto(ctx, player, undefined);
    return { ok: true as const };
  },
});
