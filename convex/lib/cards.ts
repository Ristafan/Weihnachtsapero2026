import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { CARD_TOKEN_LENGTH, looksLikeToken, newCardToken } from "./tokens";

/** Cards created for admin-added players (FR-6) are never printed in a batch. */
export const ADMIN_CARD_BATCH = 0;

export async function findCard(ctx: QueryCtx, token: string): Promise<Doc<"cards"> | null> {
  if (!looksLikeToken(token, CARD_TOKEN_LENGTH)) return null;
  return await ctx.db
    .query("cards")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
}

/** Inserts a card with a token that is not in use yet. */
export async function insertCard(
  ctx: MutationCtx,
  printBatch: number,
): Promise<{ cardId: Id<"cards">; token: string }> {
  for (;;) {
    const token = newCardToken();
    if (!(await findCard(ctx, token))) {
      const cardId = await ctx.db.insert("cards", { token, printBatch });
      return { cardId, token };
    }
  }
}
