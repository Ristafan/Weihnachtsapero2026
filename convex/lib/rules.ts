import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { listFamilies } from "./game";

export type Generation = Doc<"players">["ageGroup"];

/** Upper bound for one player's encounters (a few dozen in practice). */
const MAX_ENCOUNTERS_PER_PLAYER = 500;
const MAX_PLAYERS_PER_FAMILY = 500;

/** Every encounter the player took part in, as challenger or target, any state. */
export async function encountersOf(ctx: QueryCtx, playerId: Id<"players">): Promise<Doc<"encounters">[]> {
  const asChallenger = await ctx.db
    .query("encounters")
    .withIndex("by_challenger_state", (q) => q.eq("challengerId", playerId))
    .take(MAX_ENCOUNTERS_PER_PLAYER);
  const asTarget = await ctx.db
    .query("encounters")
    .withIndex("by_target_state", (q) => q.eq("targetId", playerId))
    .take(MAX_ENCOUNTERS_PER_PLAYER);
  return [...asChallenger, ...asTarget];
}

export function opponentOf(encounter: Doc<"encounters">, playerId: Id<"players">): Id<"players"> {
  return encounter.challengerId === playerId ? encounter.targetId : encounter.challengerId;
}

/** played(A, ·): COMPLETED, non-voided encounters per opponent, either direction (FR-31). */
export function playedCounts(
  encounters: Doc<"encounters">[],
  playerId: Id<"players">,
): Map<Id<"players">, number> {
  const counts = new Map<Id<"players">, number>();
  for (const e of encounters) {
    if (e.state !== "COMPLETED" || e.voided) continue;
    const other = opponentOf(e, playerId);
    counts.set(other, (counts.get(other) ?? 0) + 1);
  }
  return counts;
}

export type RoundInfo = {
  /** min over active members M of F of played(A, M); 0 for an empty family. */
  min: number;
  /** FR-32: shown as "Runde n" when ≥ 2. */
  round: number;
};

/** FR-31/32 for one family, from the challenger's perspective. Gone players are excluded. */
export function roundInfo(played: Map<Id<"players">, number>, activeMembers: Doc<"players">[]): RoundInfo {
  const min = activeMembers.length === 0 ? 0 : Math.min(...activeMembers.map((m) => played.get(m._id) ?? 0));
  return { min, round: min + 1 };
}

/** FR-31: A may challenge B iff played(A, B) equals the family minimum. */
export function eligibleByRound(played: Map<Id<"players">, number>, round: RoundInfo, targetId: Id<"players">) {
  return (played.get(targetId) ?? 0) === round.min;
}

export async function activeMembersOf(ctx: QueryCtx, familyId: Id<"families">): Promise<Doc<"players">[]> {
  return await ctx.db
    .query("players")
    .withIndex("by_family_status", (q) => q.eq("familyId", familyId).eq("status", "active"))
    .take(MAX_PLAYERS_PER_FAMILY);
}

/** FR-30: in a PENDING or ACTIVE encounter. */
export function isBusy(player: Doc<"players">): boolean {
  return player.openEncounterId !== undefined;
}

export type GenerationRule = {
  /** Age group of the opponent in the last COMPLETED, non-voided encounter. */
  lastGeneration: Generation;
  lastOpponentName: string;
  /**
   * False when nobody of another generation is available right now (active,
   * other family, not busy, allowed by the round rule): the player isn't forced.
   */
  enforced: boolean;
};

/**
 * FR-58: after a completed challenge or duel, the next opponent must be of a
 * different generation (age group) than the last one, if anyone like that is
 * available. Null when the player has no completed encounter yet.
 */
export async function generationRule(
  ctx: QueryCtx,
  challenger: Doc<"players">,
  encounters: Doc<"encounters">[],
): Promise<GenerationRule | null> {
  let last: Doc<"encounters"> | null = null;
  for (const e of encounters) {
    if (e.state !== "COMPLETED" || e.voided) continue;
    const at = e.endedAt ?? e._creationTime;
    if (!last || at > (last.endedAt ?? last._creationTime)) last = e;
  }
  if (!last) return null;
  const opponent = await ctx.db.get("players", opponentOf(last, challenger._id));
  if (!opponent) return null;

  const played = playedCounts(encounters, challenger._id);
  let enforced = false;
  for (const family of await listFamilies(ctx)) {
    if (family._id === challenger.familyId) continue;
    const members = await activeMembersOf(ctx, family._id);
    const round = roundInfo(played, members);
    if (members.some((m) => m.ageGroup !== opponent.ageGroup && !isBusy(m) && eligibleByRound(played, round, m._id))) {
      enforced = true;
      break;
    }
  }
  return { lastGeneration: opponent.ageGroup, lastOpponentName: opponent.name, enforced };
}

/** FR-58: whether the rule blocks this target. */
export function blockedByGeneration(rule: GenerationRule | null, target: Doc<"players">): boolean {
  return rule !== null && rule.enforced && target.ageGroup === rule.lastGeneration;
}

/** FR-26 / §6.3. */
export function duelAllowed(
  game: Doc<"game">,
  challengerFamily: Doc<"families">,
  targetFamily: Doc<"families">,
): boolean {
  return (
    game.phase === "RUNNING" &&
    challengerFamily.duelUnlocked &&
    targetFamily.duelUnlocked &&
    targetFamily.points >= challengerFamily.points
  );
}

export type ChallengeRefusal =
  | "not_running"
  | "self_inactive"
  | "self_busy"
  | "target_unknown"
  | "target_inactive"
  | "target_busy"
  | "same_family"
  | "round_rule"
  | "generation_rule";

export type ChallengeCheck =
  | { ok: true; challengerFamily: Doc<"families">; targetFamily: Doc<"families">; duelAllowed: boolean }
  | { ok: false; reason: ChallengeRefusal };

/**
 * Every guard for creating an offer and for sending a request (§7):
 * phase RUNNING, both players active and not busy, different families,
 * round rule, generation rule. Also reports whether a duel is allowed.
 */
export async function checkChallenge(
  ctx: QueryCtx,
  game: Doc<"game">,
  challenger: Doc<"players">,
  targetId: Id<"players">,
): Promise<ChallengeCheck> {
  if (game.phase !== "RUNNING") return { ok: false, reason: "not_running" };
  if (challenger.status !== "active") return { ok: false, reason: "self_inactive" };
  if (isBusy(challenger)) return { ok: false, reason: "self_busy" };

  const target = await ctx.db.get("players", targetId);
  if (!target || target.status === "deleted") return { ok: false, reason: "target_unknown" };
  if (target.status !== "active") return { ok: false, reason: "target_inactive" };
  if (target.familyId === challenger.familyId) return { ok: false, reason: "same_family" };
  if (isBusy(target)) return { ok: false, reason: "target_busy" };

  const encounters = await encountersOf(ctx, challenger._id);
  const played = playedCounts(encounters, challenger._id);
  const round = roundInfo(played, await activeMembersOf(ctx, target.familyId));
  if (!eligibleByRound(played, round, target._id)) return { ok: false, reason: "round_rule" };
  if (blockedByGeneration(await generationRule(ctx, challenger, encounters), target)) {
    return { ok: false, reason: "generation_rule" };
  }

  const challengerFamily = await ctx.db.get("families", challenger.familyId);
  const targetFamily = await ctx.db.get("families", target.familyId);
  if (!challengerFamily || !targetFamily) throw new Error("Family missing");
  return { ok: true, challengerFamily, targetFamily, duelAllowed: duelAllowed(game, challengerFamily, targetFamily) };
}
