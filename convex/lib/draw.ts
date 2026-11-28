import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

type Color = Doc<"paeckli">["color"];

const MAX_POOL = 500;

/** Enabled Päckli of a color whose `maxUses` is not reached. */
export async function availablePaeckli(ctx: QueryCtx, color: Color): Promise<Doc<"paeckli">[]> {
  const pool = await ctx.db
    .query("paeckli")
    .withIndex("by_color_enabled", (q) => q.eq("color", color).eq("enabled", true))
    .take(MAX_POOL);
  return pool.filter(isUsable);
}

export function isUsable(p: Doc<"paeckli">): boolean {
  return p.enabled && (p.maxUses === undefined || p.useCount < p.maxUses);
}

/** Päckli either player has already unwrapped (encounters that reached ACTIVE). */
export function seenPaeckli(encounters: Doc<"encounters">[]): Set<Id<"paeckli">> {
  return new Set(encounters.filter((e) => e.acceptedAt !== undefined).map((e) => e.paeckliId));
}

/**
 * §6.4: score each candidate +2 if neither player had it, +1 if its topic is
 * not in the offer yet; pick at random among the best. Pure for testing.
 */
export function pickOne(
  candidates: Doc<"paeckli">[],
  seen: Set<Id<"paeckli">>,
  chosen: Doc<"paeckli">[],
  rng: () => number = Math.random,
): Doc<"paeckli"> | null {
  const chosenIds = new Set(chosen.map((p) => p._id));
  const topics = new Set(chosen.map((p) => p.topic));
  const open = candidates.filter((p) => !chosenIds.has(p._id));
  if (open.length === 0) return null;
  const score = (p: Doc<"paeckli">) => (seen.has(p._id) ? 0 : 2) + (topics.has(p.topic) ? 0 : 1);
  const best = Math.max(...open.map(score));
  const top = open.filter((p) => score(p) === best);
  return top[Math.min(Math.floor(rng() * top.length), top.length - 1)];
}

/**
 * FR-25/27: 1 red + 2 green if a duel is allowed, otherwise 3 green.
 * Falls back to green if the red pool is empty. May return fewer than 3
 * if the pool is nearly empty.
 */
export async function drawOffer(
  ctx: QueryCtx,
  duelAllowed: boolean,
  seen: Set<Id<"paeckli">>,
): Promise<Doc<"paeckli">[]> {
  const greens = await availablePaeckli(ctx, "green");
  const chosen: Doc<"paeckli">[] = [];
  if (duelAllowed) {
    const red = pickOne(await availablePaeckli(ctx, "red"), seen, chosen);
    if (red) chosen.push(red);
  }
  while (chosen.length < 3) {
    const green = pickOne(greens, seen, chosen);
    if (!green) break;
    chosen.push(green);
  }
  return chosen;
}

/** What the offer sheet may show: never title or instructions (FR-25). */
export function paeckliSummary(p: Doc<"paeckli">) {
  return {
    paeckliId: p._id,
    color: p.color,
    topic: p.topic,
    value: p.value,
    location: p.location ?? null,
  };
}
