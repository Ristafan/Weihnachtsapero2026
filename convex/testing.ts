import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { assignFamily, type AgeGroup } from "./lib/assign";
import { requireAdmin } from "./lib/auth";
import { ADMIN_CARD_BATCH, insertCard } from "./lib/cards";
import { ensureGame } from "./lib/game";
import { insertPlayer, isNameTaken, normalizeName } from "./lib/players";

const AGE_GROUPS: AgeGroup[] = ["u30", "30-49", "50plus"];
const MAX_SEED = 50;

/**
 * FR-56: seed N fake players ("Test 1", "Test 2", …) through the normal
 * family assignment. They get admin cards (never printed) and can be removed
 * with the reset.
 */
export const seedPlayers = mutation({
  args: { adminToken: v.string(), count: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.adminToken);
    if (!Number.isInteger(args.count) || args.count < 1 || args.count > MAX_SEED) {
      return { ok: false as const, reason: "invalid_count" as const };
    }
    await ensureGame(ctx);
    let created = 0;
    for (let n = 1; created < args.count && n < 1000; n++) {
      const checked = normalizeName(`Test ${n}`);
      if (!checked.ok || (await isNameTaken(ctx, checked.nameLower))) continue;
      const ageGroup = AGE_GROUPS[Math.floor(Math.random() * AGE_GROUPS.length)];
      const familyId = await assignFamily(ctx, ageGroup);
      const { cardId, token } = await insertCard(ctx, ADMIN_CARD_BATCH);
      const player = await insertPlayer(ctx, { name: checked.name, nameLower: checked.nameLower, ageGroup, familyId, cardToken: token });
      await ctx.db.patch("cards", cardId, { playerId: player._id });
      created++;
    }
    return { ok: true as const, created };
  },
});
