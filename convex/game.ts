import { query } from "./_generated/server";
import { getGame } from "./lib/game";

/** Public game status for the phase banner and countdown (T). */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const game = await getGame(ctx);
    return {
      phase: game?.phase ?? ("LOBBY" as const),
      countdownEndsAt: game?.countdownEndsAt ?? null,
      familyCount: game?.familyCount ?? null,
    };
  },
});
