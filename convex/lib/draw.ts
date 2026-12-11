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

/**
 * Per-pair rules beyond `isUsable`: `exclusive` Päckli in an open encounter
 * are busy, `oncePerPlayer` Päckli both players completed are used up.
 */
export type Eligibility = { busy: Set<Id<"paeckli">>; doneByBoth: Set<Id<"paeckli">> };

/**
 * Reads the open (PENDING/ACTIVE) encounters. Called inside the request
 * mutation, so two players choosing the same exclusive Päckli conflict and
 * the retry sees the lock (Convex OCC).
 */
export async function eligibilityFor(
  ctx: QueryCtx,
  pairEncounters: Doc<"encounters">[],
  a: Id<"players">,
  b: Id<"players">,
): Promise<Eligibility> {
  const busy = new Set<Id<"paeckli">>();
  for (const state of ["PENDING", "ACTIVE"] as const) {
    const open = await ctx.db
      .query("encounters")
      .withIndex("by_state", (q) => q.eq("state", state))
      .take(1000);
    for (const e of open) busy.add(e.paeckliId);
  }
  const doneBy = (playerId: Id<"players">) =>
    new Set(
      pairEncounters
        .filter(
          (e) =>
            (e.challengerId === playerId || e.targetId === playerId) &&
            e.state === "COMPLETED" &&
            !e.voided &&
            (e.result === "success" || e.result === "win"),
        )
        .map((e) => e.paeckliId),
    );
  const doneByA = doneBy(a);
  const doneByBoth = new Set([...doneBy(b)].filter((id) => doneByA.has(id)));
  return { busy, doneByBoth };
}

/** Why this pair can't take the Päckli right now, or null. */
export function ineligibleReason(p: Doc<"paeckli">, e: Eligibility): "paeckli_busy" | "paeckli_unavailable" | null {
  if (!isUsable(p)) return "paeckli_unavailable";
  if (p.oncePerPlayer && e.doneByBoth.has(p._id)) return "paeckli_unavailable";
  if (p.exclusive && e.busy.has(p._id)) return "paeckli_busy";
  return null;
}

export const isEligible = (p: Doc<"paeckli">, e: Eligibility) => ineligibleReason(p, e) === null;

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

const randomOf = <T>(items: T[], rng: () => number): T | null =>
  items.length === 0 ? null : items[Math.min(Math.floor(rng() * items.length), items.length - 1)];

/**
 * FR-25/27: 1 red + 2 green if a duel is allowed, otherwise 3 green.
 * Falls back to green if the red pool is empty. May return fewer than 3
 * if the pool is nearly empty. At most one eligible `pinned` Päckli takes a
 * slot of its color first (a pinned red the red slot, a pinned green one
 * green slot); the other slots are drawn as before, without further pinned ones.
 */
export async function drawOffer(
  ctx: QueryCtx,
  duelAllowed: boolean,
  seen: Set<Id<"paeckli">>,
  eligibility: Eligibility,
  rng: () => number = Math.random,
): Promise<Doc<"paeckli">[]> {
  const eligible = async (color: Color) => (await availablePaeckli(ctx, color)).filter((p) => isEligible(p, eligibility));
  const greens = await eligible("green");
  const reds = duelAllowed ? await eligible("red") : [];
  const chosen: Doc<"paeckli">[] = [];

  const pinnedRed = randomOf(reds.filter((p) => p.pinned), rng);
  if (pinnedRed) chosen.push(pinnedRed);
  else {
    const red = pickOne(reds.filter((p) => !p.pinned), seen, chosen, rng);
    if (red) chosen.push(red);
  }
  if (!pinnedRed) {
    const pinnedGreen = randomOf(greens.filter((p) => p.pinned), rng);
    if (pinnedGreen) chosen.push(pinnedGreen);
  }
  const unpinnedGreens = greens.filter((p) => !p.pinned);
  while (chosen.length < 3) {
    const green = pickOne(unpinnedGreens, seen, chosen, rng);
    if (!green) break;
    chosen.push(green);
  }
  return chosen;
}

/**
 * §6.5 send back: same color and value, not the current one; prefer Päckli
 * not in the offer and not seen by either player. Fallback: same color,
 * nearest value. Null if nothing else of that color is available.
 */
export function pickReplacement(
  pool: Doc<"paeckli">[],
  encounter: Doc<"encounters">,
  seen: Set<Id<"paeckli">>,
  rng: () => number = Math.random,
): Doc<"paeckli"> | null {
  const others = pool.filter((p) => p._id !== encounter.paeckliId && p.color === encounter.color);
  if (others.length === 0) return null;
  const offered = new Set(encounter.offeredPaeckliIds);
  const fresh = (p: Doc<"paeckli">) => !offered.has(p._id) && !seen.has(p._id);
  const distance = (p: Doc<"paeckli">) => Math.abs(p.value - encounter.value);
  const nearest = Math.min(...others.map(distance));
  const sameValue = others.filter((p) => distance(p) === nearest);
  const preferred = sameValue.filter(fresh);
  const choices = preferred.length > 0 ? preferred : sameValue;
  return choices[Math.min(Math.floor(rng() * choices.length), choices.length - 1)];
}

/** What the offer sheet may show: never title or instructions (FR-25). */
export function paeckliSummary(p: Doc<"paeckli">) {
  return {
    paeckliId: p._id,
    color: p.color,
    topic: p.topic,
    value: p.value,
    location: p.location ?? null,
    material: p.material ?? null,
  };
}
