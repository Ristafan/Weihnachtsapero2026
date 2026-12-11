/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as analytics from "../analytics.js";
import type * as backup from "../backup.js";
import type * as cards from "../cards.js";
import type * as challenge from "../challenge.js";
import type * as encounters from "../encounters.js";
import type * as families from "../families.js";
import type * as feedback from "../feedback.js";
import type * as game from "../game.js";
import type * as lib_assign from "../lib/assign.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_cards from "../lib/cards.js";
import type * as lib_colors from "../lib/colors.js";
import type * as lib_draw from "../lib/draw.js";
import type * as lib_feed from "../lib/feed.js";
import type * as lib_feedbackQuestions from "../lib/feedbackQuestions.js";
import type * as lib_finale from "../lib/finale.js";
import type * as lib_game from "../lib/game.js";
import type * as lib_hat from "../lib/hat.js";
import type * as lib_photos from "../lib/photos.js";
import type * as lib_players from "../lib/players.js";
import type * as lib_points from "../lib/points.js";
import type * as lib_quiz from "../lib/quiz.js";
import type * as lib_ranking from "../lib/ranking.js";
import type * as lib_rules from "../lib/rules.js";
import type * as lib_tokens from "../lib/tokens.js";
import type * as paeckli from "../paeckli.js";
import type * as photos from "../photos.js";
import type * as players from "../players.js";
import type * as quiz from "../quiz.js";
import type * as testing from "../testing.js";
import type * as time from "../time.js";
import type * as tv from "../tv.js";
import type * as wrapped from "../wrapped.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  analytics: typeof analytics;
  backup: typeof backup;
  cards: typeof cards;
  challenge: typeof challenge;
  encounters: typeof encounters;
  families: typeof families;
  feedback: typeof feedback;
  game: typeof game;
  "lib/assign": typeof lib_assign;
  "lib/auth": typeof lib_auth;
  "lib/cards": typeof lib_cards;
  "lib/colors": typeof lib_colors;
  "lib/draw": typeof lib_draw;
  "lib/feed": typeof lib_feed;
  "lib/feedbackQuestions": typeof lib_feedbackQuestions;
  "lib/finale": typeof lib_finale;
  "lib/game": typeof lib_game;
  "lib/hat": typeof lib_hat;
  "lib/photos": typeof lib_photos;
  "lib/players": typeof lib_players;
  "lib/points": typeof lib_points;
  "lib/quiz": typeof lib_quiz;
  "lib/ranking": typeof lib_ranking;
  "lib/rules": typeof lib_rules;
  "lib/tokens": typeof lib_tokens;
  paeckli: typeof paeckli;
  photos: typeof photos;
  players: typeof players;
  quiz: typeof quiz;
  testing: typeof testing;
  time: typeof time;
  tv: typeof tv;
  wrapped: typeof wrapped;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
