import { v, type Infer } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { paeckliColorValidator } from "./schema";
import { requireAdmin } from "./lib/auth";
import { acceptUpload, MAX_PAECKLI_PHOTO_BYTES } from "./lib/photos";

const MAX_IMPORT = 300;
const MAX_POOL = 1000;

const optionalText = v.optional(v.union(v.string(), v.null()));

/** One Päckli in the JSON format of spec §6 (`null` allowed for optional fields). */
const editableFields = {
  color: paeckliColorValidator,
  topic: v.string(),
  value: v.number(),
  title: v.string(),
  instructions: v.string(),
  location: optionalText,
  requiresAnswer: v.optional(v.boolean()),
  answerPrompt: optionalText,
  feedSuccess: optionalText,
  feedFail: optionalText,
  feedWin: optionalText,
  maxUses: v.optional(v.union(v.number(), v.null())),
  goal: optionalText,
  material: optionalText,
  solution: optionalText,
  pinned: v.optional(v.union(v.boolean(), v.null())),
  oncePerPlayer: v.optional(v.union(v.boolean(), v.null())),
  exclusive: v.optional(v.union(v.boolean(), v.null())),
};
const paeckliInput = v.object({ id: v.string(), enabled: v.optional(v.boolean()), ...editableFields });

type PaeckliInput = Infer<typeof paeckliInput>;

/** Semantic checks the validator can't express. Returns a German problem or null. */
function problemWith(p: PaeckliInput): string | null {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(p.id)) return "id: nur Buchstaben, Ziffern und Bindestriche";
  if (!Number.isInteger(p.value) || p.value < 1 || p.value > 10) return "value: ganze Zahl von 1 bis 10";
  if (!p.title.trim() || !p.topic.trim() || !p.instructions.trim()) return "title, topic und instructions dürfen nicht leer sein";
  if (p.maxUses != null && (!Number.isInteger(p.maxUses) || p.maxUses < 1)) return "maxUses: ganze Zahl ab 1 oder null";
  if (p.requiresAnswer && !p.answerPrompt?.trim()) return "answerPrompt fehlt, obwohl requiresAnswer true ist";
  if (p.color === "green" && p.feedWin) return "feedWin gibt es nur bei roten Päckli";
  return null;
}

const orUndefined = (s: string | null | undefined) => (s?.trim() ? s.trim() : undefined);

/** Trimmed database fields of one Päckli; empty optional fields are dropped. */
function toFields(p: PaeckliInput) {
  return {
    key: p.id,
    color: p.color,
    topic: p.topic.trim(),
    value: p.value,
    title: p.title.trim(),
    instructions: p.instructions.trim(),
    location: orUndefined(p.location),
    requiresAnswer: p.requiresAnswer ?? false,
    answerPrompt: orUndefined(p.answerPrompt),
    feedSuccess: orUndefined(p.feedSuccess),
    feedFail: orUndefined(p.feedFail),
    feedWin: orUndefined(p.feedWin),
    maxUses: p.maxUses ?? undefined,
    goal: orUndefined(p.goal),
    material: orUndefined(p.material),
    solution: orUndefined(p.solution),
    pinned: p.pinned || undefined,
    oncePerPlayer: p.oncePerPlayer || undefined,
    exclusive: p.exclusive || undefined,
    enabled: p.enabled ?? true,
  };
}

/** FR-53: import / upsert by `id` (= key). All or nothing; usage counts and photos are kept. */
export const importJson = mutation({
  args: { adminToken: v.string(), paeckli: v.array(paeckliInput) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    if (args.paeckli.length === 0 || args.paeckli.length > MAX_IMPORT) {
      return { ok: false as const, reason: "invalid_paeckli" as const, problems: [`1 bis ${MAX_IMPORT} Päckli pro Import`] };
    }
    const problems: string[] = [];
    const ids = new Set<string>();
    for (const p of args.paeckli) {
      const problem = problemWith(p);
      if (problem) problems.push(`${p.id}: ${problem}`);
      if (ids.has(p.id)) problems.push(`${p.id}: doppelte id`);
      ids.add(p.id);
    }
    if (problems.length > 0) return { ok: false as const, reason: "invalid_paeckli" as const, problems };

    let inserted = 0;
    let updated = 0;
    for (const p of args.paeckli) {
      const fields = toFields(p);
      const existing = await ctx.db
        .query("paeckli")
        .withIndex("by_key", (q) => q.eq("key", p.id))
        .unique();
      if (existing) {
        await ctx.db.replace("paeckli", existing._id, { ...fields, useCount: existing.useCount, photoId: existing.photoId });
        updated++;
      } else {
        await ctx.db.insert("paeckli", { ...fields, useCount: 0 });
        inserted++;
      }
    }
    return { ok: true as const, inserted, updated };
  },
});

/** FR-53: list with usage counts. */
export const list = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const all = await ctx.db.query("paeckli").take(MAX_POOL);
    const withUrls = await Promise.all(
      all.map(async (p) => ({ p, photoUrl: p.photoId ? await ctx.storage.getUrl(p.photoId) : null })),
    );
    return withUrls
      .map(({ p, photoUrl }) => ({ ...p, photoUrl }))
      .sort((a, b) => a.color.localeCompare(b.color) || a.topic.localeCompare(b.topic) || a.title.localeCompare(b.title))
      .map((p) => ({
        paeckliId: p._id,
        key: p.key,
        color: p.color,
        topic: p.topic,
        value: p.value,
        title: p.title,
        location: p.location ?? null,
        material: p.material ?? null,
        flags: [p.pinned && "immer im Angebot", p.oncePerPlayer && "einmal pro Person", p.exclusive && "nur ein Paar gleichzeitig", p.solution && "mit Lösung"].filter(
          (f): f is string => typeof f === "string",
        ),
        enabled: p.enabled,
        useCount: p.useCount,
        maxUses: p.maxUses ?? null,
        photoUrl: p.photoUrl,
        // Everything the edit form changes.
        fields: {
          color: p.color,
          topic: p.topic,
          value: p.value,
          title: p.title,
          instructions: p.instructions,
          location: p.location ?? null,
          requiresAnswer: p.requiresAnswer,
          answerPrompt: p.answerPrompt ?? null,
          feedSuccess: p.feedSuccess ?? null,
          feedFail: p.feedFail ?? null,
          feedWin: p.feedWin ?? null,
          maxUses: p.maxUses ?? null,
          goal: p.goal ?? null,
          material: p.material ?? null,
          solution: p.solution ?? null,
          pinned: p.pinned ?? false,
          oncePerPlayer: p.oncePerPlayer ?? false,
          exclusive: p.exclusive ?? false,
        },
      }));
  },
});

/** FR-53: enable / disable a single Päckli. */
export const setEnabled = mutation({
  args: { adminToken: v.string(), paeckliId: v.id("paeckli"), enabled: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const p = await ctx.db.get("paeckli", args.paeckliId);
    if (!p) return { ok: false as const, reason: "not_found" as const };
    await ctx.db.patch("paeckli", p._id, { enabled: args.enabled });
    return { ok: true as const };
  },
});

/** True while a PENDING or ACTIVE encounter uses the Päckli. */
async function isInPlay(ctx: MutationCtx, paeckliId: Id<"paeckli">): Promise<boolean> {
  for (const state of ["PENDING", "ACTIVE"] as const) {
    const open = await ctx.db
      .query("encounters")
      .withIndex("by_state", (q) => q.eq("state", state))
      .take(1000);
    if (open.some((e) => e.paeckliId === paeckliId)) return true;
  }
  return false;
}

/**
 * FR-53: edit one Päckli, same checks as the import. Key, usage count, photo
 * and enabled stay. An open encounter keeps its value; its color can't change.
 */
export const update = mutation({
  args: { adminToken: v.string(), paeckliId: v.id("paeckli"), fields: v.object(editableFields) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const p = await ctx.db.get("paeckli", args.paeckliId);
    if (!p) return { ok: false as const, reason: "paeckli_gone" as const };
    const input = { ...args.fields, id: p.key, enabled: p.enabled };
    const problem = problemWith(input);
    if (problem) return { ok: false as const, reason: "invalid_paeckli" as const, problems: [problem] };
    if (input.color !== p.color && (await isInPlay(ctx, p._id))) {
      return { ok: false as const, reason: "paeckli_in_play" as const };
    }
    await ctx.db.replace("paeckli", p._id, { ...toFields(input), useCount: p.useCount, photoId: p.photoId });
    return { ok: true as const };
  },
});

/**
 * FR-53: delete one Päckli and its photo. Refused while it is being played,
 * otherwise both players would be stuck. Idempotent.
 */
export const remove = mutation({
  args: { adminToken: v.string(), paeckliId: v.id("paeckli") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const p = await ctx.db.get("paeckli", args.paeckliId);
    if (!p) return { ok: false as const, reason: "already_done" as const };
    if (await isInPlay(ctx, p._id)) return { ok: false as const, reason: "paeckli_in_play" as const };
    await deletePhotoFile(ctx, p.photoId, undefined);
    await ctx.db.delete("paeckli", p._id);
    return { ok: true as const };
  },
});

/** Admin: upload URL for a Päckli photo. */
export const generatePhotoUploadUrl = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    return { ok: true as const, uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/** Admin: set or replace a Päckli's photo; the old file is deleted. */
export const setPhoto = mutation({
  args: { adminToken: v.string(), paeckliId: v.id("paeckli"), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const p = await ctx.db.get("paeckli", args.paeckliId);
    if (!p) {
      await ctx.storage.delete(args.storageId);
      return { ok: false as const, reason: "not_found" as const };
    }
    if (!(await acceptUpload(ctx, args.storageId, MAX_PAECKLI_PHOTO_BYTES))) {
      return { ok: false as const, reason: "photo_invalid" as const };
    }
    await deletePhotoFile(ctx, p.photoId, args.storageId);
    await ctx.db.patch("paeckli", p._id, { photoId: args.storageId });
    return { ok: true as const };
  },
});

/** Admin: remove a Päckli's photo. */
export const removePhoto = mutation({
  args: { adminToken: v.string(), paeckliId: v.id("paeckli") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const p = await ctx.db.get("paeckli", args.paeckliId);
    if (!p?.photoId) return { ok: false as const, reason: "already_done" as const };
    await deletePhotoFile(ctx, p.photoId, undefined);
    await ctx.db.patch("paeckli", p._id, { photoId: undefined });
    return { ok: true as const };
  },
});

async function deletePhotoFile(ctx: MutationCtx, old: Id<"_storage"> | undefined, keep: Id<"_storage"> | undefined) {
  if (old && old !== keep && (await ctx.db.system.get("_storage", old))) await ctx.storage.delete(old);
}
