import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { requireAdmin, requirePlayer } from "./lib/auth";
import { colorByKey, defaultFamilyName, isDefaultFamilyName, parseColor } from "./lib/colors";
import { addFeed } from "./lib/feed";
import { listFamilies } from "./lib/game";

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

/**
 * FR-12: the admin picks a family's color, in any phase: a palette key or any
 * hex value except red and green. If another family has it, the two swap.
 * Default names ("Familie Blau") follow the color; chosen names stay.
 */
export const setColor = mutation({
  args: { adminToken: v.string(), familyId: v.id("families"), colorKey: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const parsed = parseColor(args.colorKey);
    if (!parsed.ok) return parsed;
    const family = await ctx.db.get("families", args.familyId);
    if (!family) return { ok: false as const, reason: "unknown_family" as const };
    if (family.colorKey === parsed.key) return { ok: true as const };

    const all = await listFamilies(ctx);
    const other = all.find((f) => f.colorKey === parsed.key);
    const changes = [{ family, colorKey: parsed.key }, ...(other ? [{ family: other, colorKey: family.colorKey }] : [])];
    const hasDefaultName = (f: Doc<"families">) => isDefaultFamilyName(f.name, colorByKey(f.colorKey));
    // Names that stay as they are; a new default name must not repeat one.
    const taken = all.filter((f) => !changes.some((c) => c.family._id === f._id) || !hasDefaultName(f)).map((f) => f.name);
    for (const change of changes) {
      let name = change.family.name;
      if (hasDefaultName(change.family)) {
        name = defaultFamilyName(colorByKey(change.colorKey), taken);
        taken.push(name);
      }
      await ctx.db.patch("families", change.family._id, { colorKey: change.colorKey, name });
    }
    return { ok: true as const };
  },
});
