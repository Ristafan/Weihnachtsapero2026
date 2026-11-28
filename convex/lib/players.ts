import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { AgeGroup } from "./assign";

export const NAME_MAX_LENGTH = 20;

export type NameCheck =
  | { ok: true; name: string; nameLower: string }
  | { ok: false; reason: "invalid_name" };

/** FR-7: trimmed (inner whitespace collapsed), 1–20 characters. */
export function normalizeName(raw: string): NameCheck {
  const name = raw.trim().replace(/\s+/g, " ");
  const length = [...name].length; // count code points, not UTF-16 units
  if (length < 1 || length > NAME_MAX_LENGTH) return { ok: false, reason: "invalid_name" };
  return { ok: true, name, nameLower: name.toLocaleLowerCase("de-CH") };
}

/** FR-7: unique case-insensitively among non-deleted players. */
export async function isNameTaken(
  ctx: QueryCtx,
  nameLower: string,
  exceptPlayerId?: Id<"players">,
): Promise<boolean> {
  const sameName = await ctx.db
    .query("players")
    .withIndex("by_nameLower", (q) => q.eq("nameLower", nameLower))
    .take(50);
  return sameName.some((p) => p.status !== "deleted" && p._id !== exceptPlayerId);
}

/** Inserts an active player with 0 points. Callers validate and assign first. */
export async function insertPlayer(
  ctx: MutationCtx,
  fields: {
    name: string;
    nameLower: string;
    ageGroup: AgeGroup;
    familyId: Id<"families">;
    cardToken: string;
  },
): Promise<Doc<"players">> {
  const id = await ctx.db.insert("players", { ...fields, status: "active", points: 0 });
  return (await ctx.db.get("players", id))!;
}

/** Family summary shown on the FR-9 confirmation screen. */
export async function familySummary(ctx: QueryCtx, familyId: Id<"families">) {
  const family = await ctx.db.get("families", familyId);
  if (!family) throw new Error(`Family ${familyId} missing`);
  return { familyId: family._id, name: family.name, colorKey: family.colorKey };
}
