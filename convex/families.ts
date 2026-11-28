import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { requireAdmin, requirePlayer } from "./lib/auth";
import { addFeed } from "./lib/feed";

export const FAMILY_NAME_MAX = 24;

/** FR-13: 1–24 characters, trimmed; every rename creates a feed event. */
async function applyRename(ctx: MutationCtx, family: Doc<"families">, raw: string, actorId?: Id<"players">) {
  const name = raw.trim().replace(/\s+/g, " ");
  const length = [...name].length;
  if (length < 1 || length > FAMILY_NAME_MAX) return { ok: false as const, reason: "invalid_family_name" as const };
  if (name === family.name) return { ok: true as const };
  await ctx.db.patch("families", family._id, { name });
  await addFeed(ctx, {
    type: "family_renamed",
    text: `${family.name} heisst jetzt «${name}».`,
    familyIds: [family._id],
    playerIds: actorId ? [actorId] : [],
    actorId,
  });
  return { ok: true as const };
}

/** Any active member renames their own family. */
export const rename = mutation({
  args: { sessionToken: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const me = await requirePlayer(ctx, args.sessionToken);
    if (me.status !== "active") return { ok: false as const, reason: "self_inactive" as const };
    const family = await ctx.db.get("families", me.familyId);
    if (!family) return { ok: false as const, reason: "unknown_family" as const };
    return await applyRename(ctx, family, args.name, me._id);
  },
});

/** The admin renames any family (FR-13, FR-50). */
export const renameByAdmin = mutation({
  args: { adminToken: v.string(), familyId: v.id("families"), name: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const family = await ctx.db.get("families", args.familyId);
    if (!family) return { ok: false as const, reason: "unknown_family" as const };
    return await applyRename(ctx, family, args.name);
  },
});
