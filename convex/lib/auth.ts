import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { looksLikeToken, newSessionToken } from "./tokens";

export type AuthErrorCode = "unauthorized" | "admin_unauthorized";

function authError(code: AuthErrorCode): ConvexError<{ code: AuthErrorCode }> {
  return new ConvexError({ code });
}

/**
 * Resolves a player session token to a non-deleted player, or null.
 * Use this in queries that should render a "not logged in" state instead of failing.
 */
export async function getPlayerBySession(
  ctx: QueryCtx,
  sessionToken: string | undefined | null,
): Promise<Doc<"players"> | null> {
  if (!sessionToken || !looksLikeToken(sessionToken)) return null;
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", sessionToken))
    .unique();
  if (!session) return null;
  const player = await ctx.db.get("players", session.playerId);
  if (!player || player.status === "deleted") return null;
  return player;
}

/** Player functions: throws `{ code: "unauthorized" }` if the token is invalid. */
export async function requirePlayer(
  ctx: QueryCtx,
  sessionToken: string,
): Promise<Doc<"players">> {
  const player = await getPlayerBySession(ctx, sessionToken);
  if (!player) throw authError("unauthorized");
  return player;
}

/** Admin functions: throws `{ code: "admin_unauthorized" }` if the token is invalid. */
export async function requireAdmin(ctx: QueryCtx, adminToken: string): Promise<void> {
  if (!looksLikeToken(adminToken)) throw authError("admin_unauthorized");
  const session = await ctx.db
    .query("adminSessions")
    .withIndex("by_token", (q) => q.eq("token", adminToken))
    .unique();
  if (!session) throw authError("admin_unauthorized");
}

/** Creates a new player session and returns its token. */
export async function createSession(ctx: MutationCtx, playerId: Id<"players">): Promise<string> {
  const token = newSessionToken();
  await ctx.db.insert("sessions", { token, playerId });
  return token;
}

/** Creates a new admin session and returns its token. */
export async function createAdminSession(ctx: MutationCtx): Promise<string> {
  const token = newSessionToken();
  await ctx.db.insert("adminSessions", { token });
  return token;
}
