import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { DEFAULT_FAMILY_COUNT, FAMILY_COLORS, MAX_FAMILIES, colorByKey, defaultFamilyName } from "./colors";

export const DEFAULT_REQUEST_TIMEOUT_MS = 120_000;

/** Default Familienrunde points: 4 families → [30, 20, 10, 0]. */
export function defaultFamilienrundeTable(familyCount: number): number[] {
  return Array.from({ length: familyCount }, (_, i) => (familyCount - 1 - i) * 10);
}

/** The game singleton, or null before the first mutation created it. */
export async function getGame(ctx: QueryCtx): Promise<Doc<"game"> | null> {
  return await ctx.db.query("game").first();
}

/** Phase as seen by queries; a game that doesn't exist yet is in LOBBY. */
export async function currentPhase(ctx: QueryCtx): Promise<Doc<"game">["phase"]> {
  return (await getGame(ctx))?.phase ?? "LOBBY";
}

/**
 * Returns the game singleton, creating it (and the default families) on first
 * use. Concurrent first calls conflict on the empty `game` read, so Convex
 * retries one of them and only one singleton is ever created.
 */
export async function ensureGame(ctx: MutationCtx): Promise<Doc<"game">> {
  const existing = await getGame(ctx);
  if (existing) return existing;

  const familyCount = DEFAULT_FAMILY_COUNT;
  const id = await ctx.db.insert("game", {
    phase: "LOBBY",
    familyCount,
    familienrundeTable: defaultFamilienrundeTable(familyCount),
    finaleStep: 0,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  });
  await addFamilies(ctx, familyCount);
  return (await ctx.db.get("game", id))!;
}

/** Appends families up to `count`, each with the first palette color still free. */
export async function addFamilies(ctx: MutationCtx, count: number): Promise<void> {
  const existing = await listFamilies(ctx);
  // By name, so a custom blue also counts as "Blau".
  const used = new Set(existing.map((f) => colorByKey(f.colorKey).name));
  const names = existing.map((f) => f.name);
  for (let slot = existing.length; slot < count; slot++) {
    const color = FAMILY_COLORS.find((c) => !used.has(c.name))!;
    used.add(color.name);
    const name = defaultFamilyName(color, names);
    names.push(name);
    await ctx.db.insert("families", {
      slot,
      colorKey: color.key,
      name,
      points: 0,
      duelUnlocked: false,
    });
  }
}

/** All families in display order (at most 6). */
export async function listFamilies(ctx: QueryCtx): Promise<Doc<"families">[]> {
  return await ctx.db.query("families").withIndex("by_slot").take(MAX_FAMILIES);
}
