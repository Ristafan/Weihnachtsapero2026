import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { env, mutation, query, type QueryCtx } from "./_generated/server";
import { createSession, getPlayerBySession, requireAdmin } from "./lib/auth";
import { ADMIN_CARD_BATCH, findCard, insertCard } from "./lib/cards";
import { currentPhase, ensureGame } from "./lib/game";
import { updateHat } from "./lib/hat";

const DEFAULT_CARD_COUNT = 35;
const MAX_CARDS_PER_BATCH = 200;
const MAX_CARDS = 2000;

type CardStatus =
  | { kind: "unknown" }
  | { kind: "closed" }
  | { kind: "unclaimed" }
  | { kind: "claimed_self_or_none"; name: string; gone: boolean; loggedIn: boolean }
  | { kind: "claimed_other"; name: string };

/** Shared by the `status` query and the `restore` mutation, so both decide alike. */
async function resolveCard(
  ctx: QueryCtx,
  cardToken: string,
  sessionToken: string | undefined,
): Promise<{ status: CardStatus; owner?: Doc<"players"> }> {
  const card = await findCard(ctx, cardToken);
  if (!card) return { status: { kind: "unknown" } };
  if (!card.playerId) {
    const phase = await currentPhase(ctx);
    return { status: { kind: phase === "FINISHED" ? "closed" : "unclaimed" } };
  }
  const owner = await ctx.db.get("players", card.playerId);
  // A deleted player's card is dead (soft delete hides them everywhere).
  if (!owner || owner.status === "deleted") return { status: { kind: "unknown" } };

  const current = await getPlayerBySession(ctx, sessionToken);
  if (current && current._id !== owner._id) {
    return { status: { kind: "claimed_other", name: owner.name } };
  }
  return {
    owner,
    status: {
      kind: "claimed_self_or_none",
      name: owner.name,
      gone: owner.status === "gone",
      loggedIn: current?._id === owner._id,
    },
  };
}

/** FR-3/FR-4: what scanning this card means on this device. */
export const status = query({
  args: { cardToken: v.string(), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args): Promise<CardStatus> => {
    return (await resolveCard(ctx, args.cardToken, args.sessionToken)).status;
  },
});

/**
 * FR-4 "Bist du {Name}? → Ja": logs this device in as the card owner.
 * A gone player is reactivated ("Wieder dabei?", FR-21), except after FINISHED.
 */
export const restore = mutation({
  args: { cardToken: v.string(), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { status, owner } = await resolveCard(ctx, args.cardToken, args.sessionToken);
    if (status.kind === "claimed_other") return { ok: false as const, reason: "foreign_card" as const };
    if (status.kind !== "claimed_self_or_none" || !owner) {
      return { ok: false as const, reason: "card_unknown" as const };
    }

    const game = await ensureGame(ctx);
    if (owner.status === "gone" && game.phase !== "FINISHED") {
      await ctx.db.patch("players", owner._id, { status: "active" });
      await updateHat(ctx); // a returning player may outrank the holder
    }

    const sessionToken =
      status.loggedIn && args.sessionToken ? args.sessionToken : await createSession(ctx, owner._id);
    return { ok: true as const, sessionToken, reactivated: status.gone && game.phase !== "FINISHED" };
  },
});

/** FR-1: the admin generates N cards as a new print batch. */
export const generate = mutation({
  args: { adminToken: v.string(), count: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const count = args.count ?? DEFAULT_CARD_COUNT;
    if (!Number.isInteger(count) || count < 1 || count > MAX_CARDS_PER_BATCH) {
      return { ok: false as const, reason: "invalid_count" as const };
    }
    const existing = await ctx.db.query("cards").take(MAX_CARDS);
    if (existing.length + count > MAX_CARDS) return { ok: false as const, reason: "too_many_cards" as const };

    const batch = Math.max(ADMIN_CARD_BATCH, ...existing.map((c) => c.printBatch)) + 1;
    for (let i = 0; i < count; i++) await insertCard(ctx, batch);
    return { ok: true as const, batch, count };
  },
});

/**
 * Deletes a print batch. Only unclaimed cards are deleted: a claimed card is
 * a player's login key, so it stays (and keeps the batch listed).
 */
export const deleteBatch = mutation({
  args: { adminToken: v.string(), batch: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    if (args.batch === ADMIN_CARD_BATCH) return { ok: false as const, reason: "invalid_batch" as const };
    const cards = (await ctx.db.query("cards").take(MAX_CARDS)).filter((c) => c.printBatch === args.batch);
    let deleted = 0;
    for (const card of cards) {
      if (card.playerId) continue;
      await ctx.db.delete("cards", card._id);
      deleted++;
    }
    return { ok: true as const, deleted, keptClaimed: cards.length - deleted };
  },
});

/** Cards for the admin cards tab and the print page (FR-2, FR-54). */
export const listForPrint = query({
  args: { adminToken: v.string(), batch: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    const all = await ctx.db.query("cards").take(MAX_CARDS);
    const printable = all.filter((c) => c.printBatch !== ADMIN_CARD_BATCH);
    const batches = [...new Set(printable.map((c) => c.printBatch))].sort((a, b) => a - b);
    const batch = args.batch ?? batches.at(-1) ?? null;
    return {
      baseUrl: env.PUBLIC_BASE_URL ?? null,
      batches: batches.map((b) => ({
        batch: b,
        total: printable.filter((c) => c.printBatch === b).length,
        claimed: printable.filter((c) => c.printBatch === b && c.playerId).length,
      })),
      batch,
      cards: printable
        .filter((c) => c.printBatch === batch)
        .map((c) => ({ token: c.token, claimed: c.playerId !== undefined })),
    };
  },
});
