import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const phaseValidator = v.union(
  v.literal("LOBBY"),
  v.literal("RUNNING"),
  v.literal("COUNTDOWN"),
  v.literal("FAMILIENRUNDE"),
  v.literal("FINISHED"),
);

export const encounterStateValidator = v.union(
  v.literal("PENDING"),
  v.literal("ACTIVE"),
  v.literal("COMPLETED"),
  v.literal("ABORTED"),
  v.literal("DECLINED"),
  v.literal("CANCELLED"),
  v.literal("EXPIRED"),
);

export const ageGroupValidator = v.union(
  v.literal("u30"),
  v.literal("30-49"),
  v.literal("50plus"),
);

export const paeckliColorValidator = v.union(v.literal("green"), v.literal("red"));

export default defineSchema({
  // Singleton row.
  game: defineTable({
    phase: phaseValidator,
    familyCount: v.number(),
    countdownEndsAt: v.optional(v.number()),
    countdownJobId: v.optional(v.id("_scheduled_functions")),
    familienrundeTable: v.array(v.number()), // e.g. [30, 20, 10, 0]
    finaleStep: v.number(), // 0 = not started
    // FR-44: the Familienrunde has 3 games, each entered on its own; game 3 ends the game.
    familienrundeResults: v.optional(
      v.array(
        v.object({
          game: v.number(), // 1..3
          entries: v.array(v.object({ familyId: v.id("families"), place: v.number(), points: v.number() })),
        }),
      ),
    ),
    quizStep: v.optional(v.number()), // FR-44a: question shown on the TV, 0/undefined = none
    hatHolderId: v.optional(v.id("players")),
    hatChangedAt: v.optional(v.number()), // TV 5 s highlight
    requestTimeoutMs: v.number(), // 120000
    // FR-60: where guests upload their photos of the evening (a kDrive upload folder at Infomaniak).
    photoShareUrl: v.optional(v.string()),
  }),

  // FR-60: a player's answer to "Fotos vom Abend" on the final screen (one row per player).
  photoSignups: defineTable({
    playerId: v.id("players"),
    email: v.optional(v.string()), // set = wants all photos by email the next day
    uploadOpened: v.boolean(), // tapped "Fotos hochladen" (we can't see the upload itself)
    declined: v.boolean(), // "Nein, danke" without an email
  }).index("by_player", ["playerId"]),

  // FR-61 anonymous feedback on the evening; kept on game reset.
  feedback: defineTable({
    clientId: v.string(), // random per form, makes submit idempotent
    name: v.optional(v.string()), // optional, free text
    ratings: v.record(v.string(), v.number()), // question key -> 1..5 (5 = trifft zu)
    answers: v.record(v.string(), v.string()), // question key -> text
  }).index("by_client", ["clientId"]),

  families: defineTable({
    slot: v.number(), // 0..5, display order
    colorKey: v.string(), // palette key ("blau", "gelb", …) or custom "#RRGGBB"
    name: v.string(),
    points: v.number(),
    duelUnlocked: v.boolean(),
  }).index("by_slot", ["slot"]),

  players: defineTable({
    name: v.string(),
    nameLower: v.string(),
    ageGroup: ageGroupValidator,
    familyId: v.id("families"),
    status: v.union(v.literal("active"), v.literal("gone"), v.literal("deleted")),
    cardToken: v.string(),
    points: v.number(),
    openEncounterId: v.optional(v.id("encounters")), // busy flag (FR-30)
    photoId: v.optional(v.id("_storage")), // optional profile photo (FR-57), replaces the animal's head
    photoCutout: v.optional(v.boolean()), // FR-57a: the photo is a transparent head cutout, not a square
    privacyAcceptedAt: v.optional(v.number()), // FR-3a: accepted the privacy notice when registering (admin-added players: unset)
  })
    .index("by_nameLower", ["nameLower"])
    .index("by_cardToken", ["cardToken"])
    .index("by_family_status", ["familyId", "status"])
    .index("by_status", ["status"]),

  cards: defineTable({
    token: v.string(),
    playerId: v.optional(v.id("players")),
    printBatch: v.number(),
  }).index("by_token", ["token"]),

  sessions: defineTable({ token: v.string(), playerId: v.id("players") }).index(
    "by_token",
    ["token"],
  ),

  adminSessions: defineTable({ token: v.string() }).index("by_token", ["token"]),

  paeckli: defineTable({
    key: v.string(), // "worst-xmas-song"
    color: paeckliColorValidator,
    topic: v.string(),
    value: v.number(),
    title: v.string(),
    instructions: v.string(),
    location: v.optional(v.string()),
    requiresAnswer: v.boolean(),
    answerPrompt: v.optional(v.string()),
    feedSuccess: v.optional(v.string()),
    feedFail: v.optional(v.string()),
    feedWin: v.optional(v.string()),
    maxUses: v.optional(v.number()),
    goal: v.optional(v.string()), // completion condition, under the instructions
    material: v.optional(v.string()), // shown before opening, so players can decline
    solution: v.optional(v.string()), // only after COMPLETED, behind "Lösung zeigen"
    pinned: v.optional(v.boolean()), // always in the offer when eligible (max one per offer)
    oncePerPlayer: v.optional(v.boolean()), // eligible only if one of the two hasn't completed it
    exclusive: v.optional(v.boolean()), // at most one open (PENDING/ACTIVE) encounter at a time
    enabled: v.boolean(),
    useCount: v.number(),
    // Optional photo (e.g. "guess the year"). Uploaded by the admin, kept across
    // imports and resets; its URL only reaches the two players of an ACTIVE encounter.
    photoId: v.optional(v.id("_storage")),
  })
    .index("by_key", ["key"])
    .index("by_color_enabled", ["color", "enabled"]),

  // Server-generated offers; the client only picks one Päckli from it.
  offers: defineTable({
    challengerId: v.id("players"),
    targetId: v.id("players"),
    paeckliIds: v.array(v.id("paeckli")),
    duelAllowed: v.boolean(),
    consumed: v.boolean(),
  }).index("by_challenger", ["challengerId"]),

  encounters: defineTable({
    challengerId: v.id("players"),
    targetId: v.id("players"),
    challengerFamilyId: v.id("families"),
    targetFamilyId: v.id("families"),
    offeredPaeckliIds: v.array(v.id("paeckli")),
    paeckliId: v.id("paeckli"),
    color: paeckliColorValidator,
    value: v.number(),
    state: encounterStateValidator,
    sentBack: v.boolean(),
    answer: v.optional(v.string()),
    result: v.optional(v.union(v.literal("success"), v.literal("fail"), v.literal("win"))),
    winnerId: v.optional(v.id("players")),
    loserId: v.optional(v.id("players")),
    abortVotes: v.array(v.id("players")),
    expiryJobId: v.optional(v.id("_scheduled_functions")),
    acceptedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    voided: v.boolean(),
  })
    .index("by_state", ["state"])
    .index("by_challenger_state", ["challengerId", "state"])
    .index("by_target_state", ["targetId", "state"]),

  ledger: defineTable({
    playerId: v.optional(v.id("players")),
    familyId: v.optional(v.id("families")),
    delta: v.number(),
    reason: v.union(
      v.literal("encounter"),
      v.literal("familienrunde"),
      v.literal("admin"),
      v.literal("void"),
    ),
    refId: v.optional(v.string()),
    note: v.optional(v.string()),
  }).index("by_ref", ["refId"]),

  feed: defineTable({
    type: v.string(), // "game_started" | "green_success" | …
    text: v.string(), // rendered German text, frozen at creation
    familyIds: v.array(v.id("families")),
    playerIds: v.array(v.id("players")),
    // Who triggered it; shown as the "sender" in the family chat. None = system message.
    actorId: v.optional(v.id("players")),
    hidden: v.boolean(),
  }),
});
