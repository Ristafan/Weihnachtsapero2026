/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

export const modules = import.meta.glob("../convex/**/*.ts");

export const ADMIN_PASSWORD = "test-password";

export type AgeGroup = "u30" | "30-49" | "50plus";

/** Fresh in-memory backend with an admin session and `cardCount` printed cards. */
export async function setup(cardCount = 35) {
  vi.stubEnv("ADMIN_PASSWORD", ADMIN_PASSWORD);
  const t = convexTest(schema, modules);
  const login = await t.mutation(api.admin.login, { password: ADMIN_PASSWORD });
  if (!login.ok) throw new Error("admin login failed in test setup");
  const adminToken = login.adminToken;
  if (cardCount > 0) await t.mutation(api.cards.generate, { adminToken, count: cardCount });
  const printed = await t.query(api.cards.listForPrint, { adminToken });
  const cardTokens = printed.cards.map((c) => c.token);

  let next = 0;
  const register = async (name: string, ageGroup: AgeGroup) => {
    const result = await t.mutation(api.players.register, {
      cardToken: cardTokens[next++],
      name,
      ageGroup,
    });
    if (!result.ok) throw new Error(`register ${name} failed: ${result.reason}`);
    return result;
  };

  const players = () => t.run((ctx) => ctx.db.query("players").collect());
  const families = () => t.run((ctx) => ctx.db.query("families").withIndex("by_slot").collect());

  return { t, adminToken, cardTokens, register, players, families };
}
