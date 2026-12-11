import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type FeedType =
  | "game_started"
  | "green_success"
  | "green_fail"
  | "red_win"
  | "family_renamed"
  | "hat_changed"
  | "player_gone"
  | "countdown_started"
  | "familienrunde_result"
  | "game_finished";

/** FR-40 defaults, used when a Päckli defines no template of its own. */
export const DEFAULT_TEMPLATES = {
  feedSuccess: "{a} ({familyA}) und {b} ({familyB}) schaffen «{title}». +{value} für beide.",
  feedFail: "{a} und {b} sind an «{title}» gescheitert.",
  feedWin: "{winner} ({winnerFamily}) besiegt {loser} im Duell und klaut {loserFamily} {value} Punkte.",
} as const;

export type FeedVars = Partial<
  Record<
    | "a"
    | "b"
    | "familyA"
    | "familyB"
    | "value"
    | "answer"
    | "winner"
    | "loser"
    | "winnerFamily"
    | "loserFamily"
    | "title"
    | "solution",
    string | number
  >
>;

/** Replaces `{name}` placeholders; unknown placeholders stay as they are. */
export function render(template: string, vars: FeedVars): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = vars[key as keyof FeedVars];
    return value === undefined ? match : String(value);
  });
}

/** Inserts a feed event. Text is rendered once and frozen (§6.9). */
export async function addFeed(
  ctx: MutationCtx,
  event: {
    type: FeedType;
    text: string;
    familyIds?: Id<"families">[];
    playerIds?: Id<"players">[];
    actorId?: Id<"players">;
  },
) {
  await ctx.db.insert("feed", {
    type: event.type,
    text: event.text,
    familyIds: event.familyIds ?? [],
    playerIds: event.playerIds ?? [],
    actorId: event.actorId,
    hidden: false,
  });
}
