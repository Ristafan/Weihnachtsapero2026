# Die Weihnachtsfamilien – Solution Design (Option A: Convex + React on Vercel)
Version 1.0 · 28 Nov 2026 · implements `claude/app-requirements.md` v1.0

**Decision:** Convex (backend: database, rules, realtime, timers) + React/Vite SPA (frontend) hosted on Vercel.
**Why:** every Convex mutation is a serializable transaction with automatic retry (race safety for registration, accept and result), queries are reactive over a WebSocket (realtime within ~2 s for free), scheduled functions give server-side timers, and the frontend deploys on Vercel the way you already know.

---

## Status (11 Dec 2026)

**Live:** everything below is merged into `main` and deployed to www.wfamilien.ch (Vercel + Convex prod). The record of what is live is the merge history: `git log --oneline --merges main`. The requirements for each feature are in `docs/app-requirements.md`; this design document still describes the MVP as of 28 Nov (sections 1–16) and has not been updated for the later features.

| Area | State | Requirements |
|---|---|---|
| MVP (build plan days 1–7): cards + print page, registration and family assignment, challenges, encounters, results, points, hat, feed, TV, phases, admin board, export, seed, load test | done | spec §1–§10 |
| UI overhaul: animal family photo, chat feed, leaderboard TV, analytics | done | |
| Profile photos with head cutout, leader on the family tab, scrollable family chat, generation rule | done | FR-57, FR-57a, FR-36a, FR-20, FR-58 |
| Finale: 2nd and 1st family together, player podium, analytics last | done | FR-45 |
| Familienrunde in three games, quiz about the game on TV and phones | done | FR-44, FR-44a |
| Päckli photos (admin upload, shown only during the active encounter) and fields `goal`, `material`, `solution`, `pinned`, `oncePerPlayer`, `exclusive`; answers for red Päckli | done | spec §6 |
| Avatar clothes by age group | done | FR-57b |
| Personal review ("Rückblick") with share image; photos of the evening sign-up, admin tab "Fotos" | done | FR-59, FR-60 |
| Anonymous feedback page `/feedback`, admin tab "Feedback" | done | FR-61 |
| Number of families changeable in the lobby with registered players; family colors from a palette or as custom hex | done | FR-11, FR-12 |

**Checks:** 115 rule tests pass (`npm test`); `npm run build` passes (only the known chunk-size warning).

**Before the party (in the admin board on production; the code can't confirm these):**
- Number of families and their colors set (tab "Übersicht"), matching the glow bracelets.
- Päckli pool imported, and photos uploaded for the photo Päckli.
- Upload link for the photos of the evening set in the tab "Fotos".
- Cards printed and one test card scanned; test players removed, phase is LOBBY (see §13).
- JSON export taken after the final deploy (freeze, §11).

**Decisions from §16 and the spec's open points:**
- Domain: www.wfamilien.ch, live.
- Hosting: Convex + Vercel.
- Familienrunde: three games plus the quiz, built (FR-44, FR-44a).
- Family colors: set by the admin, no code change needed (FR-12).
- Still open: a tie for the overall win is currently shared.

---

## 1. Architecture

```mermaid
flowchart LR
  subgraph Clients
    P[Player phones<br/>iOS Safari / Android Chrome]
    TV[TV browser /tv]
    A[Admin /admin]
  end
  subgraph Vercel
    SPA[Static React SPA<br/>index.html + JS/CSS]
  end
  subgraph Convex Cloud
    Q[Queries<br/>reactive, read-only]
    M[Mutations<br/>transactions, all rules]
    S[Scheduler<br/>expiry, countdown]
    DB[(Convex DB)]
  end
  P & TV & A -- HTTPS load --> SPA
  P & TV & A <-- WebSocket: subscribe + call --> Q & M
  M --> DB
  Q --> DB
  M -- runAfter/runAt --> S --> M
```

- **Vercel** only serves static files. There is no Vercel function and no server code there.
- **Convex** owns all state and every rule. Clients call mutations and subscribe to queries. When a mutation commits, Convex re-runs every affected query and pushes the new result to the subscribed clients.
- **No push notifications, no service worker** (spec §8). Live updates go over the WebSocket only, with a resync whenever the page becomes visible again.

### Principles
1. **The client is never trusted.** Every mutation resolves the caller from a token and re-checks every rule.
2. **One code path per state change.** Points change only through `addPoints()`; encounter states only through the functions in `encounters.ts`.
3. **Queries shape the data for each screen.** A query returns only the fields that screen may see, so points that must stay hidden never leave the server (FR-37, FR-38).
4. **Idempotent by state.** A mutation checks the current state first. A second "Geschafft" finds the encounter already `COMPLETED` and returns without changing anything.

---

## 2. Repository layout

```
weihnachtsfamilien/
├─ convex/
│  ├─ schema.ts
│  ├─ lib/
│  │  ├─ auth.ts        # requirePlayer(ctx, token), requireAdmin(ctx, token)
│  │  ├─ points.ts      # addPoints(): ledger + cached totals + duel unlock + hat
│  │  ├─ rules.ts       # playedCount, roundRule, duelAllowed, isBusy
│  │  ├─ draw.ts        # offer drawing, send-back replacement
│  │  ├─ ranking.ts     # competition ranking (1,2,2,4) + alphabetical ties
│  │  ├─ hat.ts         # updateHat()
│  │  ├─ feed.ts        # templates + render + addFeed()
│  │  ├─ colors.ts      # family palette (no red/green)
│  │  └─ tokens.ts      # random URL-safe tokens
│  ├─ game.ts           # phase, start, countdown, Familienrunde, finale, reset
│  ├─ cards.ts          # generate, card status, claim/restore
│  ├─ players.ts        # register, me, leave, rejoin
│  ├─ families.ts       # rename
│  ├─ challenge.ts      # challenge list, createOffer
│  ├─ encounters.ts     # request, accept, decline, cancel, sendBack, result, abort, expire
│  ├─ tv.ts             # TV state query
│  ├─ admin.ts          # login + all admin queries/mutations
│  ├─ paeckli.ts        # import, toggle, list
│  ├─ backup.ts         # full JSON export
│  ├─ time.ts           # serverNow (clock offset)
│  └─ testing.ts        # seed fake players (admin only)
├─ src/
│  ├─ main.tsx, App.tsx, router.tsx
│  ├─ lib/ (session.ts, clock.ts, useVisibilityResync.ts, format.ts)
│  ├─ player/ (PlayerApp, FamilyTab, ChallengeTab, overlays/…)
│  ├─ tv/ (TvScreen, Rankings, Feed, Countdown, FinaleReveal, HatHighlight)
│  ├─ admin/ (Login, Dashboard, Players, Encounters, Feed, Paeckli, Cards, PrintCards)
│  ├─ entry/ (CardEntry, Register, Welcome)
│  └─ ui/ (Button, ConfirmDialog, FamilyBlock, PaeckliBox, PhaseBanner, Sheet)
├─ tests/               # convex-test + vitest (acceptance tests §10)
├─ scripts/
│  ├─ loadtest.ts       # 35 simulated players against the dev deployment
│  └─ paeckli.sample.json
├─ index.html, vite.config.ts, tailwind config, vercel.json
```

---

## 3. Data model (`convex/schema.ts`)

Points are kept in an append-only ledger **and** cached on players/families. Both are written in the same transaction by `addPoints()`, so they cannot diverge. `_id` and `_creationTime` are added automatically by Convex.

```ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const phase = v.union(
  v.literal("LOBBY"), v.literal("RUNNING"), v.literal("COUNTDOWN"),
  v.literal("FAMILIENRUNDE"), v.literal("FINISHED"));

const encounterState = v.union(
  v.literal("PENDING"), v.literal("ACTIVE"), v.literal("COMPLETED"),
  v.literal("ABORTED"), v.literal("DECLINED"), v.literal("CANCELLED"),
  v.literal("EXPIRED"));

export default defineSchema({
  game: defineTable({                       // singleton
    phase,
    familyCount: v.number(),
    countdownEndsAt: v.optional(v.number()),
    countdownJobId: v.optional(v.id("_scheduled_functions")),
    familienrundeTable: v.array(v.number()), // e.g. [30,20,10,0]
    finaleStep: v.number(),                  // 0 = not started
    hatHolderId: v.optional(v.id("players")),
    hatChangedAt: v.optional(v.number()),    // TV 5 s highlight
    requestTimeoutMs: v.number(),            // 120000
  }),

  families: defineTable({
    slot: v.number(),                        // 0..5, display order
    colorKey: v.string(),                    // "blau", "gelb", …
    name: v.string(),
    points: v.number(),
    duelUnlocked: v.boolean(),
  }).index("by_slot", ["slot"]),

  players: defineTable({
    name: v.string(),
    nameLower: v.string(),
    ageGroup: v.union(v.literal("u30"), v.literal("30-49"), v.literal("50plus")),
    familyId: v.id("families"),
    status: v.union(v.literal("active"), v.literal("gone"), v.literal("deleted")),
    cardToken: v.string(),
    points: v.number(),
    openEncounterId: v.optional(v.id("encounters")), // busy flag (FR-30)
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

  sessions: defineTable({ token: v.string(), playerId: v.id("players") })
    .index("by_token", ["token"]),

  adminSessions: defineTable({ token: v.string() }).index("by_token", ["token"]),

  paeckli: defineTable({
    key: v.string(),                         // "worst-xmas-song"
    color: v.union(v.literal("green"), v.literal("red")),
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
    enabled: v.boolean(),
    useCount: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_color_enabled", ["color", "enabled"]),

  offers: defineTable({                      // server-generated, client only picks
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
    color: v.union(v.literal("green"), v.literal("red")),
    value: v.number(),
    state: encounterState,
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
    reason: v.union(v.literal("encounter"), v.literal("familienrunde"),
                    v.literal("admin"), v.literal("void")),
    refId: v.optional(v.string()),
    note: v.optional(v.string()),
  }).index("by_ref", ["refId"]),

  feed: defineTable({
    type: v.string(),          // "game_started" | "green_success" | …
    text: v.string(),          // rendered German text, frozen at creation
    familyIds: v.array(v.id("families")),
    playerIds: v.array(v.id("players")),
    hidden: v.boolean(),
  }),
});
```

**Notes**
- `played(A,B)` is computed from `encounters` (COMPLETED, not voided) through the two `by_*_state` indexes. A player has at most a few dozen encounters, so no extra counter table is needed.
- The family feed (FR-20) reads the newest ~60 feed events and filters by `familyIds` in code, because Convex has no "array contains" index. At this scale that's fine.
- A soft-deleted player keeps `status: "deleted"`. Name uniqueness ignores deleted players.

---

## 4. Identity and sessions

| Who | Credential | Stored on device | Sent with |
|---|---|---|---|
| Player | `sessions.token` (32 chars, random) | `localStorage["wf.session"]` | every player query/mutation as `sessionToken` |
| Admin | `adminSessions.token` after password check against env `ADMIN_PASSWORD` | `localStorage["wf.admin"]` | every admin function as `adminToken` |
| TV | none (public, read-only, no points before FINISHED) | – | – |

The player key and the admin key are separate, so the game master can be logged in as both in the same browser (spec §2).

**Card flow (`/k/:token`)**, via query `cards.status(token, sessionToken?)`, which returns one of:
- `unknown` → "Diese Karte kennen wir nicht."
- `unclaimed` → registration screen. `players.register(cardToken, name, ageGroup)` claims the card, creates the player and a session, and returns the session token.
- `claimed_self_or_none` → "Bist du {Name}?" → `cards.restore(cardToken)` creates a new session for that player. A `gone` player sees "Wieder dabei?" instead, which reactivates them.
- `claimed_other` → "Diese Karte gehört {Name}." No account switch.

Because the card is the key, a lost localStorage (private tab, Android scanner apps that open their own in-app browser) is fixed by scanning the card again.

**Admin-created players (FR-6):** the admin creates a player, the server creates a card token for them, and the admin board shows a QR code for `/k/<token>`. That follows the same restore path.

**Tokens:** `crypto.getRandomValues` → base64url. Cards use 12 characters (short QR code), sessions use 32.

---

## 5. Function catalogue

P = player (needs `sessionToken`), A = admin (needs `adminToken`), T = public, I = internal (scheduler only).

### Queries (reactive)
| Function | Auth | Returns |
|---|---|---|
| `game.public` | T | phase, countdownEndsAt, familyCount |
| `players.me` | P | me (name, points, status), my family (name, color, **points**), members (names, gone flag), family feed (last 10), phase |
| `challenge.list` | P | other families with round number, members with `available` / `grey` / `generation` / `busy` (no points), `generationHint` |
| `encounters.mine` | P | my open encounter, shaped by role and state (see §7) |
| `tv.state` | T | family ranking (place, color, name), top 5 (place, name, color, hat), last 5 feed lines, phase, countdown, hat highlight, finale step data. **Points included only when phase = FINISHED.** |
| `admin.*` | A | dashboard counts, players, encounters (with a flag for ACTIVE older than 30 min), feed incl. hidden, Päckli with usage, cards |

### Mutations
| Function | Auth | Purpose |
|---|---|---|
| `time.now` | T | returns `Date.now()` for the clock offset |
| `players.register` | T | FR-7/8: validate, assign family, claim card, create session |
| `cards.restore` | T | session restore / rejoin |
| `players.leave` | P | Tschüss (FR-21) |
| `families.rename` | P/A | FR-13 + feed event |
| `challenge.createOffer` | P | FR-25/26/27: draw 3 Päckli, store offer |
| `encounters.request` | P | FR-28: pick from offer → PENDING, schedule expiry |
| `encounters.cancel` | P (challenger) | → CANCELLED |
| `encounters.accept` / `decline` | P (target) | → ACTIVE / DECLINED |
| `encounters.acceptOnBehalf` | P (challenger) | FR-29 dead-phone accept |
| `encounters.sendBack` | P (either) | swap Päckli once |
| `encounters.greenResult` | P (either) | Geschafft / Nicht geschafft (+ answer) |
| `encounters.iLost` | P (either) | red: the caller is the loser |
| `encounters.abort` | P (either) | green: immediate; red: vote, both needed |
| `encounters.expire` | I | PENDING → EXPIRED if still pending |
| `game.start` / `startCountdown` / `submitFamilienrunde` / `finaleNext` / `reset` | A | phases (§9) |
| `game.enterFamilienrunde` | I | when the countdown reaches 0 |
| `admin.*` | A | add/edit/move/gone/reactivate/delete player, correct points, void/resolve encounter, hide feed, set family count, generate cards, import Päckli, seed |
| `backup.export` | A | full state as JSON (called once, so a mutation or one-shot query) |

---

## 6. Core algorithms

### 6.1 Family assignment (FR-8)
Inside `players.register` (one transaction):
1. Load the active players of each family through `by_family_status`.
2. Candidates = families with the minimum active count → then minimum count of the registrant's age group → then `Math.random()` among the rest (Convex seeds randomness per run, so a retry is consistent).
3. Insert the player and patch the card.

Two simultaneous registrations read the same player rows. Convex's optimistic concurrency detects the conflict and retries one of them, which then sees the new player. No locks are needed.

### 6.2 Round rule (FR-31/32)
```
playedWith(A) = map targetOrChallengerId → count of COMPLETED, non-voided encounters
for family F ≠ A.family:
  members = active players of F
  min = min(playedWith[m] ?? 0 for m in members)
  round = min + 1
  member m: grey if playedWith[m] > min
            busy if m.openEncounterId set
            generation if lastGen set and m.ageGroup == lastGen   (FR-58)
            else available (and phase == RUNNING and A not busy)
```
FR-58: `lastGen` = age group of the opponent in A's most recent COMPLETED, non-voided encounter (by `endedAt`). It is only set (enforced) when some active, non-busy, round-eligible player in another family has a different age group; otherwise A isn't forced. `checkChallenge` refuses with `generation_rule`, so the rule holds in `createOffer` and again in `request`.

### 6.3 Duel permission (FR-26)
`duelAllowed(A,B) = phase == RUNNING && famA.duelUnlocked && famB.duelUnlocked && famB.points >= famA.points`.
It is checked in `createOffer` and checked **again** in `request`. If it no longer holds and the chosen Päckli is red, `request` rejects with "Duell nicht mehr möglich – wähle ein anderes Päckli".

### 6.4 Offer draw (FR-27)
For each needed color: candidates = enabled Päckli of that color with `maxUses` not reached. Score each candidate: +2 if neither player had it before, +1 if its topic isn't already in this offer. Pick at random among the highest scores. Store the offer. The client receives only color, topic, value and location.

### 6.5 Send back
Candidates = same color, same value, not the current one, not already offered or seen by either player if possible. Fallback: same color, nearest value. Patch `paeckliId` and `value`, set `sentBack = true`, adjust usage counts. Both phones update automatically through `encounters.mine`.

### 6.6 Points: `addPoints(ctx, entries[], reason, refId)`
The **only** function that changes points:
1. Insert the ledger rows.
2. Patch the cached `points` on the player and/or family.
3. If a family's delta ≠ 0 and `!duelUnlocked`, set it to true (FR-15).
4. Call `updateHat(ctx)`.

Scoring calls it like this:
- **Green success, value v:** both players +v, both families +v.
- **Green fail:** no call.
- **Red, stake s:** winner +s, winner's family +s, loser's family −s.
- **Void:** the negated entries of the original, with reason `void`.

### 6.7 Hat (FR-36)
`updateHat`: `best` = the active players with the highest points (> 0).
- No holder, or the holder isn't active → the holder becomes the top player (alphabetical within a tie), or nobody.
- Holder still active → change only if `best.points > holder.points` (strictly).
- On a change: patch the game (`hatHolderId`, `hatChangedAt`) and add a feed event "Die Weihnachtsmütze wandert zu {Name}".

It is also called from `leave`, the admin gone/delete actions and corrections.

### 6.8 Ranking (FR-33)
Sort by points descending, then name ascending. `place = index + 1` unless the points equal the previous entry's, in which case it shares the previous place. This one helper is used for families, individuals and the finale.

### 6.9 Feed templates (FR-40)
`render(template, vars)` replaces `{a} {b} {familyA} {familyB} {value} {answer} {winner} {loser} {winnerFamily} {loserFamily} {title}`. Defaults live in `lib/feed.ts`. Text is rendered once when the event is created, so a family renamed later doesn't rewrite history. The answer is trimmed and capped at 60 characters.

---

## 7. Encounter lifecycle on Convex

| Step | Mutation | Guards (all re-checked on the server) | Effects |
|---|---|---|---|
| Offer | `createOffer(targetId)` | phase RUNNING, both players active and not busy, different families, round rule | insert offer |
| Request | `request(offerId, paeckliId)` | offer belongs to the caller, not consumed, Päckli in the offer, all offer guards again, duel guard if red | encounter PENDING, `openEncounterId` set on **both** players, `expiryJobId = scheduler.runAfter(120 s, expire)`, offer consumed, Päckli `useCount++` |
| Cancel | `cancel` | caller = challenger, state PENDING | CANCELLED, clear both busy flags, cancel the job |
| Decline | `decline` | caller = target, PENDING | DECLINED, clear busy, cancel the job |
| Accept | `accept` / `acceptOnBehalf` | PENDING; phase not FINISHED (COUNTDOWN allowed for requests made earlier) | ACTIVE, `acceptedAt`, cancel the job |
| Expire | `expire` (I) | still PENDING (otherwise no-op) | EXPIRED, clear busy |
| Send back | `sendBack` | ACTIVE, `!sentBack` | swap Päckli (§6.5) |
| Green result | `greenResult(success, answer?)` | ACTIVE, green, answer filled if required | COMPLETED + `addPoints` + feed, clear busy |
| Red result | `iLost` | ACTIVE, red | caller = loser; COMPLETED + `addPoints` + feed, clear busy |
| Abort | `abort` | ACTIVE | green → ABORTED; red → add vote, ABORTED when both have voted |

**Why the races are safe:**
- *One open encounter per player:* `request` reads both players' `openEncounterId` and writes it. Two concurrent requests to the same target conflict, Convex retries one, and the retry sees the target as busy and is rejected.
- *Double taps:* the second call sees a state other than ACTIVE and returns `{ ok: false, reason: "already_done" }`. The client ignores it.
- *Accept vs expiry at 120 s:* both mutations check `state === "PENDING"`, and whichever commits first wins.

**What `encounters.mine` sends to each phone:**
- Challenger, PENDING → waiting screen: target name, Päckli summary, buttons "Abbrechen" and "Auf diesem Handy annehmen".
- Target, PENDING → request modal: challenger name and family, color, topic, value, `expiresAt`.
- Both, ACTIVE → full Päckli (title, instructions, location, answer prompt), `sentBack`, and for red, the abort vote status.
- Briefly after the end (e.g. 5 s, using `endedAt` from the last finished encounter) → a result toast ("+3 für beide!"). This is also what tells the challenger that their request was declined or expired.

---

## 8. Time and timers

- **The server is the clock.** `countdownEndsAt` and the request `expiresAt` are server timestamps.
- **Clock offset:** on load and on every `visibilitychange → visible`, the client calls `time.now`, measures the round trip, and stores `offset = serverNow + rtt/2 − Date.now()`. The countdowns render `endsAt − (Date.now() + offset)` with a 250 ms `setInterval`.
- **Queries never use the current time for decisions.** Convex doesn't re-run a query just because time passes, so expiry and phase changes are **state** written by scheduled mutations, never computed in a query.
- **Scheduler jobs:** request expiry (`runAfter(120_000)`) and the countdown end (`runAt(countdownEndsAt)`). Every job re-checks the state, so a job that fires late or is no longer needed does nothing.

---

## 9. Game phases

| Admin action | Mutation | Server effects |
|---|---|---|
| Spiel starten | `game.start` | LOBBY → RUNNING, feed "Das Spiel hat begonnen" |
| Finale Familienrunde (min) | `game.startCountdown(minutes)` | RUNNING → COUNTDOWN, `countdownEndsAt`, schedule `enterFamilienrunde`, feed event; pending requests stay acceptable until they expire |
| (automatic) | `game.enterFamilienrunde` | COUNTDOWN → FAMILIENRUNDE |
| Familienrunde-Ergebnis | `game.submitFamilienrunde(entries[{familyId, place, points}])` | `addPoints` per family (reason `familienrunde`), feed, abort every PENDING/ACTIVE encounter, → FINISHED |
| Finale: Weiter | `game.finaleNext` | `finaleStep++` (1…F = families from last to first, F+1 = individual winner, F+2 = Danke) |
| Reset (2 confirmations) | `game.reset` | delete players, sessions, encounters, offers, ledger, feed; zero the families; unclaim the cards; reset Päckli usage; phase LOBBY. Deletes in batches if needed |

The family count can only change while no player exists (FR-11). Changing it recreates the family rows from the palette.

**Palette (`lib/colors.ts`):** Blau `#2F6FDB`, Gelb `#F2C230`, Pink `#E84A9A`, Orange `#F28A2E`, Violett `#8A5CD6`, Türkis `#1FB5B0`. Adjust to match the glow bracelets you buy. Text on each color gets a contrast-checked foreground (dark text on Gelb, Orange and Türkis).

---

## 10. Frontend

### 10.1 Stack
React 18+, TypeScript, Vite, React Router, Tailwind CSS, `convex/react` (`ConvexProvider`, `useQuery`, `useMutation`), `qrcode` (admin and print page). No state library is needed, because Convex queries are the state.

### 10.2 Routes
| Route | Screen |
|---|---|
| `/` | session → `PlayerApp`; no session → "Scanne deine Karte, um mitzuspielen" |
| `/k/:token` | `CardEntry` (register / restore / foreign card / rejoin) → then redirects to `/` |
| `/tv` | `TvScreen` (landscape, no interaction) |
| `/admin` | login → tabs: Übersicht · Spieler · Begegnungen · Feed · Päckli · Karten |
| `/admin/print` | print layout, 8 cards per A4, `@page` CSS |

`vercel.json` rewrites every path to `/index.html` (SPA fallback).

### 10.3 Player app layers
```
PhaseBanner (top, sticky)                         ← game.public
┌ Overlay priority (full screen, one at a time):
│  1. ActiveEncounter   (encounters.mine state ACTIVE)
│  2. IncomingRequest   (I'm the target, PENDING)
│  3. WaitingForTarget  (I'm the challenger, PENDING)
│  4. ResultToast       (recently ended, auto-dismiss)
└ Tabs: Meine Familie | Herausfordern (bottom bar, 64 px)
```
- **Meine Familie:** a `FamilyBlock` in the family color with name (rename sheet), family points, my points, members, family feed, and a "Tschüss" button (with confirmation) at the bottom.
- **Herausfordern:** accordion of families with "Runde n". Tapping a member opens a bottom sheet with 3 `PaeckliBox` gift boxes (red/green, topic, value, location). Tapping one sends the request, and the waiting overlay appears.
- **Buttons:** each mutation button shows a pending state and is disabled while the call runs. The server still guarantees correctness.

### 10.4 Realtime robustness on phones
- **`useVisibilityResync`:** on `visibilitychange → visible`, refresh the clock offset and force a reconnect if the client is disconnected. Convex reconnects on its own, and the subscribed queries then deliver fresh state, which covers acceptance test 15.
- **Connection indicator:** a small "Verbindung wird hergestellt …" bar when the Convex client reports it is not connected (for more than 3 s, to avoid flicker).
- **Mutations while offline** are queued by the Convex client and sent on reconnect. Every mutation re-checks the state, so a late "Annehmen" on an already expired request is rejected cleanly, with a German message.

### 10.5 Mobile checklist (iOS Safari 16+, Android Chrome)
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`; padding with `env(safe-area-inset-*)`.
- Layout heights in `dvh` (falling back to `vh`); the bottom tab bar sits above the home indicator.
- Inputs at `font-size: 16px` or larger (prevents the iOS zoom on focus); `autocomplete="off"`, `autocapitalize="words"` for names, `enterkeyhint="done"`.
- `touch-action: manipulation`, no hover-only states, tap targets ≥ 48 px (main buttons 56–64 px), body text ≥ 18 px, respect the system text size (`rem` units).
- `overscroll-behavior: none` on the app shell (no accidental pull-to-refresh during a duel).
- Modals as full-screen layers with focus trapping; no `alert()` or `confirm()` (own `ConfirmDialog`).
- A web app manifest and an Apple touch icon (optional extra for adding to the home screen); `theme-color` dark green.
- German only, Swiss spelling (no "ß"), text labels on every button.
- Test matrix: one iPhone (Safari), one Android (Chrome + the default camera QR scanner), WLAN and 4G, large text setting on, low-power mode on.

### 10.6 Look
Dark green `#12372A` background, cream `#F6F1E4` surfaces, gold `#C9A227` accents, red `#C8102E` / green `#1F8A4C` only for Päckli. Gift boxes are drawn in CSS/SVG (box, ribbon, bow). Family colors appear as full-width blocks, chips and dots. System font stack for speed, with one display font for titles (self-hosted to avoid a slow load).

### 10.7 TV (`/tv`)
- 16:9 grid: family ranking (left, large), top 5 with hat icon (right), feed of the last 5 lines (bottom), phase banner and countdown (top/overlay).
- Text ≥ 32 px, high contrast, gentle animations when ranks change.
- Hat change → 5 s highlight while `now − hatChangedAt < 5 s`.
- Finale reveal driven by `finaleStep`: families appear from last to first **with points**, then the individual winner, then "Danke".
- Screen Wake Lock API (re-requested on visibility change); a hidden "tap to go fullscreen" on first load; fully automatic after that.

### 10.8 Admin
Works on phone and laptop. Confirmation dialogs on every phase action. The players table has inline actions, and "Spieler hinzufügen" shows a QR code. The encounters list is filterable by state, with "Auflösen" (set result / abort) and "Annullieren" (void). The feed list has a hide toggle. The Päckli page has JSON import (validated with a zod or Convex validator, upsert by `key`), an enable toggle and usage counts. The cards page has "N Karten erzeugen" and a link to the print page. Export downloads `weihnachtsfamilien-backup-<time>.json`.

### 10.9 Print page (FR-2)
A4 portrait, 2 × 4 cards of 105 × 74 mm (A7). Each card has a QR code (error correction M, about 30 mm), "Die Weihnachtsfamilien", "Scannen und mitspielen", and a small Christmas ornament. `@media print` hides everything else. Print to PDF from Chrome, scale 100 %, no margins.

---

## 11. Environments and deployment

| | Convex | Vercel | Used for |
|---|---|---|---|
| Local | `npx convex dev` (your dev deployment) | `npm run dev` (Vite) | coding; test on your phone over the LAN via Vite's `--host` |
| Preview | dev deployment | preview URL per push, env `VITE_CONVEX_URL` = dev URL | testing on real phones before merging |
| Production | prod deployment | production domain | test run (7/8 Dec) and the party |

**Production build on Vercel:**
- Build command: `npx convex deploy --cmd 'npm run build'`. This pushes the Convex functions and schema first, then builds the SPA with the prod `VITE_CONVEX_URL` injected.
- Vercel env (Production): `CONVEX_DEPLOY_KEY` (from the Convex dashboard).
- Convex env (prod and dev): `ADMIN_PASSWORD`, `PUBLIC_BASE_URL` (used in the QR links).

**Domain:** decide and connect it **before printing the cards (9 Dec)**, because the QR codes contain it. A short domain (e.g. a cheap `.ch`) gives a smaller QR code. Fallback: a fixed `weihnachtsfamilien.vercel.app` project name.

**Region:** if Convex offers an EU region when you create the project, choose it (lower latency from Switzerland). Otherwise the default works fine for this load.

**Freeze:** final deploy on Fri 11 Dec, then no more pushes to `main`. Take a JSON export after the deploy, and keep the previous Vercel deployment ready for an instant rollback.

---

## 12. Testing

1. **Rule tests (`tests/`, vitest + `convex-test`).** One test per acceptance test in spec §10, run against the real Convex functions with an in-memory backend. Priorities: assignment balance (1), duel lock and unlock (2, 3, 5), duel scoring and negative points (4), round rule and late arrivals (6), busy, expiry and decline (7), send back (8), dead-phone accept (9), idempotency (10), Tschüss and the hat (11, 12), countdown and phases (13, 14), points hidden on the TV (17).
2. **Load test (`scripts/loadtest.ts`).** 35 `ConvexClient` instances in Node, each registering and then challenging and accepting at random for 10 minutes. It checks invariants after the run: no player in two open encounters, ledger sum = cached totals, no points in the `tv.state` output.
3. **Device test.** The §10.5 matrix on preview URLs, including a phone locked for 5 minutes (acceptance test 15).
4. **Test run 7/8 Dec** on production with seeded players, then `game.reset`.

---

## 13. Running it on 12 Dec

- **Before 17:00:** open `/tv` on the TV (fullscreen, wake lock), log in on the admin board on your phone and on a laptop, take an export, and check the phase is LOBBY. Do a test scan with a spare card, then delete that player.
- **During:** the admin board flags stuck ACTIVE encounters (> 30 min); the Convex dashboard shows logs and errors live. Export a backup every hour (a reminder in the admin board).
- **If something breaks:** reload the clients first; roll back the Vercel deployment; as a last resort, carry on on paper from the last export (spec §8).
- **After the event:** export a final archive if you want one, save the private copy described in the privacy notice (FR-3a), delete the backup exports from the evening, then run reset and delete the player data (or the whole Convex deployment) **by 31 Dec 2026 at the latest**, and switch off the kDrive link by then (privacy notice, spec §8).

---

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| A Convex outage on the night | Very unlikely for one evening; hourly exports + paper fallback |
| Phones fall asleep and miss requests | Visibility resync; the 120 s window; the target is usually standing right next to the challenger anyway (a talk-first rule) |
| House WLAN is weak | Works on mobile data as well (cloud hosted); small JS bundle (target < 200 KB gzipped) |
| Android scanner opens an in-app browser with separate storage | Card = key; restore by scanning again |
| Free plan concurrency limits during bursts | Narrow queries (one per screen area), no polling; the load test verifies it; upgrade if the load test shows limits |
| Wrong domain on printed cards | Domain fixed before 9 Dec; print one test card and scan it |
| Scope creep before 6 Dec | Spec §11 out of scope; the build order below puts the playable core first |

---

## 15. Build plan

| Day | Deliverable |
|---|---|
| Sun 29 Nov | Repo, Convex + Vercel connected, domain chosen, schema, palette, auth helpers, card generation + print page, registration + assignment, `players.me`, deploy to production URL |
| Mon 30 Nov | Challenge list (round rule, busy), offers, request / accept / decline / cancel / expire, dead-phone accept |
| Tue 1 Dec | Active encounter UI, send back, results, abort, `addPoints` + ledger, duel unlock, scoring tests |
| Wed 2 Dec | Feed + templates, hat, rankings, TV screen |
| Thu 3 Dec | Phases: start, countdown, Familienrunde entry, finale reveal; phase banners |
| Fri 4 Dec | Admin board: players, points corrections, encounters (void/resolve), feed hide, Päckli import, export, seed |
| Sat 5 Dec | Mobile polish (§10.5), visual design pass, load test |
| Sun 6 Dec | **MVP done:** full acceptance test pass on real phones, fixes |
| 7/8 Dec | Test run on production, calibrate the Familienrunde points |
| 11 Dec | Final deploy + freeze |

## 16. Open decisions
- Domain name (needed by 9 Dec).
- Final family colors and hex values (to match the bracelets).
- Convex region (choose when creating the project).
- Päckli pool content (separate step; the importer accepts the format in spec §6).