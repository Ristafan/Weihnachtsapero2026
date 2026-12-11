# Die Weihnachtsfamilien – Web App Requirements
Version 1.0 · 28 Nov 2026 · status: ready for implementation
 
**Companion document:** the player-facing rules (German): [Die Weihnachtsfamilien – Spielanleitung](https://claude.ai/artifact/2FzgTfPpFGJPqydviVbT5n). If this document and the guide disagree, flag it; this document is the more precise one for implementation.
 
---
 
## 1. Context
 
- **Event:** private Christmas apéro ("Weihnachtsapéro"), Sat 12 Dec 2026, roughly 17:00–23:00, at a family home in Switzerland. ~25 guests, two generations (≈20–27 and ≈50–65 years old). Mostly Swiss German speakers.
- **Goal of the game:** guests are split into mixed fictional "families" and spend the evening challenging people from other families. The real goal is to get people talking who normally wouldn't. The app must stay out of the way: short phone moments, big buttons, nothing to install.
- **Who builds it:** the organizer (a computer science student) together with Claude, in a separate coding chat in this project.
- **Deadlines:** working MVP by Sun 6 Dec · test run Mon 7 / Tue 8 Dec · cards printed Wed 9 / Thu 10 Dec · final deploy Fri 11 Dec · on-site setup Sat 12 Dec from 15:00.
## 2. Surfaces
 
| Surface | Route (suggestion) | Who | Device |
|---|---|---|---|
| Player app | `/` (+ `/k/<token>` card entry) | every guest | own smartphone, mobile browser |
| TV screen | `/tv` | everyone, read-only | laptop or smart TV browser, 16:9 landscape |
| Admin board | `/admin` | game master (+ helper) | phone and/or laptop |
 
The game master also plays. Admin session and player session must coexist in the same browser (separate auth).
 
## 3. Glossary
 
- **Family:** a fictional team (default 4). Has a color, a name, family points and a duel-unlocked flag.
- **Player:** a registered guest. Has a name, an age group, a family, personal points and a status (`active` / `gone`).
- **Card:** a printed card with a unique QR code. It is the player's login key.
- **Päckli:** a challenge card from the pool. **Green = Challenge** (cooperative, both score), **Red = Duell** (competitive, winner steals the stake).
- **Encounter:** one challenge between a challenger and a target, using one Päckli.
- **Value:** points for green Päckli, stake for red Päckli.
- **Feed:** a list of game events shown on the TV and in the family tab.
- **Hat holder:** the active player with the most personal points. Wears a physical Santa hat.
- **Familienrunde:** the final all-family contest, played offline; the admin enters its results.
## 4. Game phases
 
```
LOBBY → RUNNING → COUNTDOWN → FAMILIENRUNDE → FINISHED
```
 
| Phase | Entered by | Registration | New encounters | Open encounters can finish | TV shows |
|---|---|---|---|---|---|
| LOBBY | initial state | yes | no ("Das Spiel startet bald") | – | welcome + how to join |
| RUNNING | admin "Spiel starten" | yes | yes | yes | rankings + feed |
| COUNTDOWN | admin "Finale Familienrunde" + minutes | yes | no | yes | big countdown + rankings |
| FAMILIENRUNDE | automatically when countdown ends | yes | no | yes | "Familienrunde läuft" |
| FINISHED | admin confirms Familienrunde results | no | no | no (auto-abort the rest) | finale reveal |
 
- All phase changes are admin actions with a confirmation dialog, except COUNTDOWN → FAMILIENRUNDE, which happens when the countdown reaches 0.
- Pending requests that exist when COUNTDOWN starts may still be accepted until they expire.
- Admin-only "Reset game" for testing (wipes players, encounters, feed, points; keeps pool and cards). Behind a second confirmation.
## 5. Functional requirements
 
### 5.1 Cards and identity
 
- **FR-1 Card generation.** The admin generates N cards (default 35). Each card gets a random URL-safe token (≥ 10 characters). Its QR code points to `https://<host>/k/<token>`.
- **FR-2 Printable cards.** A print page (HTML, printed to PDF from the browser) lays out cards with: the QR code, the title "Die Weihnachtsfamilien", and one line "Scannen und mitspielen". Small format (e.g. 8 per A4), simple and Christmassy. No names.
- **FR-3 Unclaimed card scanned** → registration screen (5.2).
- **FR-3a Privacy notice (added 11 Dec 2026).** The registration has a required checkbox "Ich bin einverstanden, dass mein Vorname, meine Altersgruppe und meine Spieldaten für das Spiel gespeichert werden." The full notice opens inline ("Datenschutzhinweis lesen"); reading it is optional, accepting is required. The server refuses `register` without `privacyAccepted: true` and stores `privacyAcceptedAt`. The notice is also at `/datenschutz`, linked from the profile photo sheet and the photos question (text in `src/privacy/PrivacyNotice.tsx`). Admin-added players (FR-6) are registered in person, without the checkbox.
- **FR-4 Claimed card scanned:**
  - no session on this device, or a session of the same player → "Bist du {Name}?" → Ja → logged in as that player (session restore).
  - session of a different player → "Diese Karte gehört {Name}." No account switch. (Scanning other people's cards has no game function.)
- **FR-5 Session.** A long-lived session token (cookie and/or localStorage) survives reloads and the browser going to the background.
- **FR-6 Admin-created players** get a fresh token. The admin board shows a QR code or link to log that player in on any phone.
### 5.2 Registration and family assignment
 
- **FR-7 Fields:**
  - first name: required, trimmed, 1–20 characters. Must be unique (case-insensitive) among non-deleted players. If taken: "Den Namen gibt es schon. Nimm einen Spitznamen."
  - age group: three big buttons: `unter 30` · `30–49` · `50+`.
- **FR-8 Assignment algorithm** (atomic, safe under simultaneous registrations):
  1. Candidate families = those with the fewest **active** players.
  2. Tie → those with the fewest active players of the registrant's age group.
  3. Tie → random.
- **FR-9 Confirmation screen:** a full-width block in the family color: "Du bist in Familie {Name}", plus "Nimm dir ein Leuchtband in {Farbe}".
- **FR-10** Registration is possible in all phases except FINISHED.
### 5.3 Families
 
- **FR-11 Count (updated 11 Dec 2026):** 2–6, default 4. The admin can change it in phase LOBBY, also with registered players. Existing families keep their players, name and color. Shrinking removes the last families and is refused while they still have players (the admin moves them first). A change resets the Familienrunde table to the default for the new count.
- **FR-12 Colors (updated 11 Dec 2026):** the admin picks each family's color from a palette or as a custom color (color picker or hex value), in any phase. The server refuses red and green tones; a custom color gets the closest German color name (for "Leuchtband in …"). Picking another family's color swaps the two; a default name follows the color, a chosen name stays; a game reset keeps the colors. The palette has **no red and no green** (those mean Päckli types). Default order: Blau, Gelb, Pink, Orange, Violett, Türkis; also available: Weiss, Hellblau, Flieder, Silber, Braun. Each color has a display name (German) and a hex value; the colors should roughly match the glow bracelets.
- **FR-13 Name:** default "Familie {Farbe}". Any member can rename it (1–24 characters) from the family tab; the admin can rename it too. Every rename creates a feed event.
- **FR-14 Points:** integer, may be negative. Starts at 0.
- **FR-15 Duel unlock flag:** false at start. It becomes true permanently the first time the family's points change for any reason (encounter, admin correction, Familienrunde). It never resets.
### 5.4 Player app – general
 
- **FR-16** Two tabs at the bottom: **Meine Familie** · **Herausfordern**.
- **FR-17 Global overlays** (above both tabs):
  - an incoming challenge request (modal, see 5.6);
  - the active encounter screen while an encounter is ACTIVE (5.6);
  - a phase banner: LOBBY "Das Spiel startet bald" · COUNTDOWN "Familienrunde in mm:ss – keine neuen Herausforderungen" · FAMILIENRUNDE "Familienrunde läuft" · FINISHED "Danke fürs Mitspielen!".
- **FR-18 Re-sync** immediately when the page becomes visible again (`visibilitychange`), so a phone taken out of a pocket shows pending requests at once.
### 5.5 Tab "Meine Familie"
 
- **FR-19** Shows family color and name (with a rename button), family points, own personal points, and the member list (names only, **no** individual points; gone players marked or hidden).
- **FR-20** Family activity feed: the last ~10 feed events that involve a member of this family.
- **FR-21 "Tschüss" button** at the bottom → confirm dialog → status `gone`. The player disappears from challenge lists, their points stay, and a feed event "{Name} verabschiedet sich" is created. A gone player can be reactivated by the admin (or by scanning their card again → "Wieder dabei?").
### 5.6 Tab "Herausfordern" and the encounter lifecycle
 
**List**
 
- **FR-22** Lists all other families (color + name), collapsible. Expanding shows active members. Each member is one of:
  - **available** (tappable),
  - **grey** (not eligible under the round rule, FR-31),
  - **busy** ("spielt gerade"; in a PENDING or ACTIVE encounter).
- **FR-23** A family header shows "Runde 2", "Runde 3" … when the challenger's round with that family is ≥ 2.
- **FR-24** Your own family is not listed. Nothing is tappable outside the RUNNING phase.
**Offer**
 
- **FR-25** Tapping an available member creates an **offer** of 3 Päckli for this attempt:
  - **duel allowed** → 1 red + 2 green;
  - otherwise → 3 green.
  
  Each Päckli shows only its color, topic, value and an optional location hint. Content stays hidden.
- **FR-26 Duel allowed** if and only if all of these hold, checked when the offer is created and again when the request is sent:
  - the phase is RUNNING;
  - both families are duel-unlocked (FR-15);
  - the target's family points ≥ the challenger's family points.
- **FR-27 Draw:** random among enabled Päckli of the needed color. Prefer Päckli that neither player has had before. Avoid the same topic twice in one offer where possible. Respect `maxUses`, `pinned`, `oncePerPlayer` and `exclusive` (§6).
**Request**
 
- **FR-28** The challenger picks one Päckli → an encounter is created in state `PENDING`:
  - the challenger sees "Warte auf {Name} …" with an **Abbrechen** button;
  - the target's phone shows a modal: challenger name + family, Päckli color, topic and value, with **Annehmen** / **Ablehnen**;
  - a request expires after **120 s** (`EXPIRED`).
- **FR-29 Dead-phone fallback.** On the challenger's waiting screen: "Auf diesem Handy annehmen" → "Ich bin {Name} und nehme an" → accepted. Honor-based.
- **FR-30** A player can be in at most **one** open (PENDING or ACTIVE) encounter at a time, as challenger or target. A new request is refused if either side is busy.
**Active encounter**
 
- On accept → `ACTIVE`. **Both** phones show the unwrapped Päckli: title, instructions, location (if any), the answer field (if required) and the result controls.
- **Send back (once per encounter):** either player taps "Passt gerade nicht". The server swaps in another Päckli of the **same color and same value** (fallback: same color, nearest value) and both phones show the new one. No re-acceptance is needed. A second send-back is not possible.
- **Result, green Päckli:** either player taps **Geschafft** or **Nicht geschafft**. If `requiresAnswer`, the answer field (max 100 characters) must be filled before "Geschafft". The first tap wins; the result is idempotent (double taps are ignored).
- **Result, red Päckli:** each phone shows **Ich habe verloren**. The first player to tap is the loser, the other is the winner (with a confirm dialog). There is no draw option; the players replay until there is a winner. If `requiresAnswer`, the answer must be filled in before "Ich habe verloren" and is available as `{answer}` in `feedWin`.
- **Abort:**
  - green: either player can abort at once;
  - red: both players must tap "Abbrechen".
  
  Aborted encounters don't count. The admin can resolve or abort any encounter (5.11).
- **Final states:** `COMPLETED` (with result), `ABORTED`, `DECLINED`, `CANCELLED`, `EXPIRED`. Only `COMPLETED` counts as played.
**Encounter state machine**
 
```
PENDING ──accept──▶ ACTIVE ──result──▶ COMPLETED
   │                  └──abort──▶ ABORTED
   ├──decline──▶ DECLINED
   ├──cancel (challenger)──▶ CANCELLED
   └──120 s──▶ EXPIRED
```
 
### 5.7 Round rule (who may be challenged)
 
- **FR-31** Let `played(A,B)` = the number of COMPLETED encounters between A and B, in either direction. Challenger A may challenge target B in family F (F ≠ A's family) if and only if:
  `played(A,B) == min over active members M of F of played(A,M)`
  - In effect, everyone in F must be played once before anyone in F can be played a second time, and so on.
  - Only the challenger's perspective is checked; the target can always decline.
  - Gone players are excluded from the minimum.
  - A late arrival in F (played 0) has to be played before A can replay others in F. This is intended.
- **FR-32** The family's round number for A = that minimum + 1 (shown as "Runde n" when n ≥ 2).
- **FR-58 Generation rule (added 10 Dec 2026).** After A has completed a challenge or duel (COMPLETED, not voided), A's next opponent must be of a different generation (age group: `u30`, `30-49`, `50plus`) than the opponent of that last encounter.
  - The rule only applies while at least one person of another generation is **available** to A (active, other family, not busy, allowed by FR-31). Otherwise A is not forced and may challenge anyone the round rule allows.
  - Only the challenger's perspective is checked, like FR-31. The generation is the opponent's current age group.
  - Members blocked only by this rule are shown greyed with the label "später"; a hint above the list names the last opponent.
### 5.8 Scoring
 
| Event | Challenger / players | Families |
|---|---|---|
| Green, Geschafft, value v | both players +v | both families +v |
| Green, Nicht geschafft | 0 | 0 |
| Red, stake s, winner W, loser L | W +s · L unchanged | W's family +s · L's family −s |
| Familienrunde | – | per family as entered by the admin |
| Admin correction | ± as entered | ± as entered |
 
- Personal points never decrease except through admin corrections.
- Family points can go below 0. Family points ≠ the sum of personal points.
- **Implementation note:** use an append-only **points ledger** (entries for player and/or family, with a reason and a reference to the encounter or admin action) and derive the totals. Voiding an encounter then means adding reversing entries.
### 5.9 Rankings, hat and TV
 
- **FR-33 Ranking:** competition ranking with shared places for ties (1, 2, 2, 4). Within a tie, sort alphabetically.
- **FR-34 Family ranking:** all families, by family points.
- **FR-35 Individual ranking:** **active** players only, by personal points. The TV shows the **top 5**. Gone players drop off the list; their points still count for their family.
- **FR-36 Hat holder:** the active player with the most personal points (> 0).
  - The holder changes only when someone strictly exceeds the current holder, or the holder leaves; then the next highest takes it.
  - Each change creates a feed event "Die Weihnachtsmütze wandert zu {Name}" and a 5-second highlight on the TV.
- **FR-36a Leader on the phone (added 10 Dec 2026).** The hat holder is the leader.
  - While a player is the leader, their "Meine Familie" tab shows a card "Du bist in Führung!" (no points shown).
  - When a player newly becomes the leader (usually right after a challenge or duel), their phone shows a short pop-up "Du bist neu in Führung!" once, after any encounter screen has closed. It closes with "Weiter" or after 8 seconds. It only appears for a change in the last 5 minutes, and each phone remembers that it was shown.
- **FR-37 TV layout** (16:9, readable from ~3 m, body text ≥ 32 px):
  - family ranking: place, color swatch, name;
  - top 5 individuals: place, name, family color dot, hat icon for the holder;
  - feed: the last 5 events;
  - phase banners and the countdown.
  
  **No points are shown on the TV before FINISHED.** Auto-reconnect; no interaction needed after load.
- **FR-38** Players' phones never show other families' or other players' points.
 
### 5.10 Feed
 
- **FR-39 Event types:** game started, encounter completed (green success, green fail, red win), family renamed, hat changed, player gone, countdown started, Familienrunde result, game finished.
- **FR-40 Templates:** each Päckli may define its own templates (`feedSuccess`, `feedFail`, `feedWin`); otherwise defaults are used. Placeholders: `{a}` `{b}` (player names), `{familyA}` `{familyB}`, `{value}`, `{answer}`, `{winner}` `{loser}`, `{winnerFamily}` `{loserFamily}`, `{solution}`. Examples:
  - green with answer: „{a} ({familyA}) und {b} ({familyB}) sind sich einig: «{answer}» ist der schlimmste Weihnachtssong aller Zeiten. +{value} für beide."
  - default red: „{winner} ({winnerFamily}) besiegt {loser} im Duell und klaut {loserFamily} {value} Punkte."
  - default green fail: „{a} und {b} sind an «{title}» gescheitert."
- **FR-41** The admin can hide any feed event (soft delete). Hidden events disappear from the TV and from phones in real time.
### 5.11 Final Familienrunde and finale
 
- **FR-42** The admin presses "Finale Familienrunde" and enters minutes (default 10) → phase COUNTDOWN with a server-side `countdownEndsAt`. Phones and TV show the live countdown, and a feed event is created.
- **FR-43** At 0 → phase FAMILIENRUNDE (automatic). Open ACTIVE encounters may still be completed.
- **FR-44 Result entry (updated 10 Dec 2026):** the Familienrunde has **three games**, entered one by one. Per game the admin enters the placement per family. Points are prefilled from a configurable table (default for 4 families: 30 / 20 / 10 / 0; ties allowed, tied families get the same points) and can be edited per family. Each confirmation books ledger entries + a feed event; open encounters are auto-aborted (a game entered during COUNTDOWN ends it).
  - Every game can be entered again to correct it; only the difference is booked.
  - Game 3 (the quiz, FR-44a) is entered like the others (placement + points per family, based on the families' correct guesses), but only after games 1 and 2.
  - Once all three games are entered, the admin presses "Spiel beenden und Finale starten" (with confirmation) → phase FINISHED. After that the results can't be corrected here any more.
- **FR-44a Quiz (game 3):** each family answers ten questions about the game. The app computes the answers from the data it stores anyway, counting played encounters only (COMPLETED, not voided):
  1. best duel win rate (families without duels don't count); 2. most points lost in duels; 3. most duels started (as challenger); 4. most green Päckli done (both families of a successful green encounter collect one); 5. most points from green Päckli; 6. most encounters overall; 7. fewest encounters; 8. challenged most often (target of a played encounter); 9. the pair of families that played each other most often; 10. the pair of families behind the very first (non-hidden) TV feed entry of a finished challenge or duel (renames, hat changes etc. don't count).
  - Ties list all tied families. The admin sees the answer sheet with every family's value once games 1 and 2 are entered.
  - **Guessing:** once games 1 and 2 are entered, the TV shows all ten questions (no answers), and every phone shows them on "Meine Familie", so families who can't see the TV can guess too. Answers revealed on the TV also appear on the phones (without point details).
  - The admin reveals the answers on the TV one question at a time (Weiter / Zurück / Ausblenden). The TV shows the question and the answering families; details with points are left out (no points on the TV before FINISHED).
- **FR-45 Finale reveal on the TV,** stepped by the admin ("Weiter"; updated 10 Dec 2026):
  1. families from last to 3rd, one per step, each with its **family points**; then **2nd and 1st together** in one step;
  2. the top 3 players (active, with points > 0) on a podium, one place per step: 3rd, then 2nd, then 1st (never 2nd and 1st together). Tied players share a place and appear together;
  3. a "Danke" screen;
  4. the last screen: the analytics from the admin "Analytik" tab (family points over time, counts, most active players, most popular Päckli), laid out for the TV.
### 5.12 Admin board
 
- **FR-46 Auth:** a single admin password (environment variable), with its own session.
- **FR-47 Dashboard:** current phase, player and encounter counts, phase buttons (Spiel starten · Finale Familienrunde [Minuten] · Familienrunde-Ergebnis · Finale: Weiter), each with a confirmation.
- **FR-48 Players:** list with name, family, age group, personal points, status and open encounter. Actions:
  - add player (name, age group, optional family override; shows a login QR);
  - edit name;
  - move to another family;
  - mark as gone / reactivate;
  - delete (soft: hidden everywhere; their ledger entries remain unless corrected).
- **FR-49 Points:** correct personal and/or family points (± with a reason). Logged in the ledger; no feed event.
- **FR-50 Families:** rename; set the count (in the LOBBY, FR-11) and the colors (FR-12).
- **FR-51 Encounters:** list of all encounters (time, players, Päckli, state, result). Actions:
  - void a COMPLETED encounter (reverses its points);
  - resolve an ACTIVE one (set the result or abort);
  - flag ACTIVE encounters older than 30 min.
- **FR-52 Feed:** list with a hide/unhide toggle.
- **FR-53 Päckli pool:** import from a JSON file, list, enable/disable single Päckli, see usage counts. **Added 11 Dec 2026:** edit all fields of a Päckli (same checks as the import; id, photo, usage count and enabled stay; green/red cannot change while it is being played) and delete it with its photo (confirmation; refused while it is being played; points already won stay). A later import with the same id overwrites edits and brings deleted Päckli back.
- **FR-54 Cards:** generate tokens and open the print page.
- **FR-55 Export:** download the full game state as JSON (backup).
- **FR-56 Test tools:** reset the game; seed N fake players (for the test run).
### 5.13 Profile photo (added 28 Nov 2026)

- **FR-57 Optional profile photo.** Every player is shown as an animal character in a sweater of the family color. A player may upload a photo of themselves, which replaces the animal's head everywhere (family photo, chat, challenge list, request screens, TV). Entry points: after registration ("Foto hinzufügen – freiwillig") and at any time by tapping the own character in the top bar. The player can replace or remove the photo; the admin can upload, replace or remove any player's photo (also for moderation).
  - The phone crops the image to a centered square and scales it to 320×320 JPEG before uploading; the server accepts only JPEG/PNG/WebP up to 400 KB.
  - The upload screen says that everyone at the party and the TV see the photo, and that it is deleted after the event.
- **FR-57b Clothes by age group (added 11 Dec 2026).** The body always stays in the family color, but its cut shows the age group, with or without photo: `u30` a hoodie (hood around the head, drawstrings), `30-49` a Christmas sweater (ribbed collar, cream zigzag band), `50plus` a cardigan over a white shirt collar (V neck, buttons). The details sit at neck and shoulders so they also show in the small bust avatars. Queries that return a player's photo URL also return their `ageGroup`.
- **FR-57a Head cutout (added 10 Dec 2026).** If the phone finds a face in the chosen photo, it cuts out the head (face and hair) with a transparent background and frames it so the face sits where the animal's head is, about as large. The head then sits directly on the sweater, without a round frame. If no face is found or the phone can't run the detection, the round photo (FR-57) is used.
  - Runs on the phone with two small MediaPipe models (face detector + selfie segmenter), self-hosted under `/mediapipe` and loaded only when a photo is picked. No photo leaves the phone before the upload.
  - The result is a 320×320 PNG; the player record notes that it is a cutout.
  - Replacing or removing a photo, deleting a player and resetting the game delete the stored files. The JSON export contains only file references, not the images.
- **FR-59 Personal final screen "Rückblick" (added 11 Dec 2026).** As soon as the TV shows the last finale screen (analytics), every phone switches to the player's own review: avatar, family, a playful title from the stats (e.g. "Duell-Ass", "Teamgeist", "Kontaktwunder"), points, place, encounters, challenges done, duels won : lost, families met, favourite opponent, favourite topic, own answers. A phone only receives its own stats. "Zum Familien-Chat" goes back to the game; a button there returns to the review.
  - **Share image:** the phone draws a 1080×1920 PNG (story format) with these stats and the avatar (photo included if it can be loaded, else the animal). "Rückblick teilen" opens the system share sheet (WhatsApp, email, Instagram …) where the browser supports sharing files; "Bild speichern" always works.
- **FR-60 Photos of the evening (added 11 Dec 2026).** Before the review, the phone asks once: "Fotos hochladen" (opens the upload link and signs up for all photos by email the next day), "Nur Fotos erhalten" (email only) or "Nein, danke". Both sign-up options need an email address. The review keeps buttons to upload or sign up later, or to change the email.
  - The admin sets the upload link in the tab "Fotos" (a kDrive upload folder at Infomaniak, as named in the privacy notice; https only). Without a link only "Fotos erhalten" is offered.
  - The admin sees name, family, email, whether the person tapped "Fotos hochladen" (the upload itself happens at the file service) and who declined, and can copy all emails at once.
  - Emails are only visible to the admin, are part of the JSON export and are deleted with the players on reset.
- **FR-61 Feedback page (added 11 Dec 2026).** `/feedback` is open to anyone with the link, without a card or login. It asks 10 statements on the scale "trifft zu · trifft eher zu · teils-teils · trifft eher nicht zu · trifft nicht zu" and 5 open questions (texts in `convex/lib/feedbackQuestions.ts`). Every question is optional; at least one must be answered to send.
  - Anonymous: an entry is never linked to a player. A name field is optional free text.
  - A double tap or a retry saves the entry once. Limits: name 60, answer 2000 characters, 500 entries in total.
  - The personal review (FR-59) links to the page.
  - Admin tab "Feedback": summary bar per statement, every entry with time and name (or "Anonym"), delete per entry (confirmation), CSV download.
  - Feedback is kept on game reset and is part of the JSON export.
## 6. Päckli pool (data format)
 
The content is written in a separate step. The app must work with ~40–80 Päckli.
 
```json
{
  "id": "worst-xmas-song",
  "color": "green",
  "topic": "Debatte",
  "value": 3,
  "title": "Der schlimmste Weihnachtssong",
  "instructions": "Einigt euch auf den schlimmsten Weihnachtssong aller Zeiten.",
  "location": null,
  "requiresAnswer": true,
  "answerPrompt": "Welcher Song?",
  "feedSuccess": "{a} ({familyA}) und {b} ({familyB}) sind sich einig: «{answer}» ist der schlimmste Weihnachtssong aller Zeiten. +{value} für beide.",
  "feedFail": null,
  "feedWin": null,
  "maxUses": null,
  "enabled": true
}
```
 
- `color`: `green` | `red`. `value`: points (green) or stake (red), suggested range 1–3.
- `location`: optional hint, e.g. "Duft-Set", "Garage", "Klavier". The traditional scent set is used through Päckli with `location: "Duft-Set"`.
- `maxUses`: optional cap for Päckli that rely on limited material.
- **Added 11 Dec 2026 (all optional; Päckli without them behave as before):**
  - `goal`: completion condition, shown on the opened Päckli under `instructions`.
  - `material`: what the players need and where to get it. Shown before opening (offer, request) and on the opened Päckli.
  - `solution`: answer of estimate and quiz Päckli. Sent to the phones only after the encounter is COMPLETED; the result toast then stays open with a button "Lösung zeigen". Feed placeholder `{solution}`.
  - `pinned`: always in the offer when eligible; at most one pinned Päckli per offer (random). A pinned green takes one green slot, a pinned red the red slot.
  - `oncePerPlayer`: a pair is eligible only if at least one of the two has not yet completed it successfully (green "Geschafft" or a finished duel; failed, declined, sent-back or voided attempts don't count).
  - `exclusive`: at most one open (PENDING or ACTIVE) encounter with this Päckli. Locked from the request until it ends or is sent back; not drawn while locked; choosing it from an older offer is refused ("Dieses Päckli ist gerade besetzt – wähle ein anderes."); send back skips it. Checked in the request transaction.
  - If `requiresAnswer`, the opened Päckli shows "Zum Abschliessen tippt ihr gemeinsam eure Antwort ein: {answerPrompt}". `requiresAnswer` is allowed for red Päckli too.
- **Photo (added 11 Dec 2026):** a Päckli may have one photo (e.g. "guess the year"). It is not part of the JSON: the admin uploads it in the Päckli list (resized on the device to ≤ 1600 px). Re-imports and the game reset keep it. Its URL is sent only to the two players of an accepted (ACTIVE) encounter: never in offers, requests, the TV or to anyone else.
## 7. Data model (suggestion)
 
- **Game** (singleton): phase, familyCount, countdownEndsAt, familienrundePointsTable, finaleRevealStep, settings.
- **Family:** id, colorKey, name, duelUnlocked.
- **Player:** id, name, ageGroup (`u30` | `30-49` | `50plus`), familyId, status (`active` | `gone` | `deleted`), cardToken, createdAt.
- **Card:** token, playerId (nullable), createdAt.
- **Paeckli:** as in section 6, plus a usage counter.
- **Encounter:** id, challengerId, targetId, offeredPaeckliIds[], paeckliId, color, value, state, sentBack (bool), answer, result (`success` | `fail` | winnerId), abortVotes[], createdAt, acceptedAt, completedAt.
- **LedgerEntry:** id, playerId (nullable), familyId (nullable), delta, reason (`encounter` | `familienrunde` | `admin` | `void`), refId, createdAt.
- **FeedEvent:** id, type, text (rendered at creation), familyIds[], hidden, createdAt.
Totals (personal and family points) are derived from the ledger or cached and updated in the same transaction.
 
## 8. Non-functional requirements
 
- **Platforms:** iOS Safari 16+ and current Android Chrome. Mobile-first; nothing to install; no push notifications. (iPhones only deliver web push for sites added to the home screen, so in-app banners, the TV and spoken announcements are used instead.)
- **Realtime:** state changes reach all affected clients within ~2 s (SSE or WebSocket, with a polling fallback).
- **Server-side rules:** every rule (eligibility, duel permission, scoring, phases, one open encounter per player) is enforced on the server inside transactions. The client is never trusted. Registration, acceptance and result submission must be safe against double taps and races.
- **Time:** server-authoritative timestamps; countdowns are computed from the server's `countdownEndsAt`.
- **Load:** ~35 phones + TV + admin. Trivial, but no single slow query should block the realtime loop.
- **Hosting:** in the cloud (reachable over mobile data *and* the house WLAN), not on a laptop at the venue. Persistent storage that survives a restart.
- **Usability for 50+ and tipsy guests:**
  - tap targets ≥ 48 px; body text ≥ 18 px; high contrast;
  - every main action in ≤ 2 taps;
  - confirmation for destructive actions (Tschüss, Ich habe verloren);
  - short German texts, no icon-only buttons.
- **Language:** all UI in German, Swiss spelling ("ss", never "ß"). Code, comments and commits in English.
- **Look:** Christmassy but calm (dark green/cream/gold or similar), Päckli drawn as red and green gift boxes, family colors from FR-12.
- **Privacy (updated 11 Dec 2026):** first names and an age group, an optional profile photo (FR-57) and an optional email (FR-60); no accounts. What is stored, who sees it and how long it is kept is in the privacy notice (FR-3a): all data at Vercel and Convex is deleted by 31 Dec 2026 at the latest (the reset also deletes all photos).
- **Robustness:** JSON export (FR-55) as backup. If the app fails, the game master can continue on paper from the last export.
## 9. Tech suggestion (non-binding, decide in the coding chat)
 
- **Default:** one Node.js server (e.g. Fastify or Express) + SQLite (e.g. `better-sqlite3`, simple synchronous transactions) + Server-Sent Events + a small frontend (plain HTML/JS or Svelte). Deploy on a small VPS or Fly.io with a persistent volume.
- **Alternative:** PocketBase (SQLite, realtime and an admin UI built in), with the game rules in hooks.
- **QR codes:** the `qrcode` package; cards are printed from an HTML print page to PDF.
## 10. Acceptance tests (for the test run on 7/8 Dec)
 
1. Register 8 test players with mixed age groups → families stay balanced in size, and age groups are spread.
2. Right after "Spiel starten": only green Päckli are offered everywhere (duels locked).
3. After the first green success between families X and Y: both are unlocked; a member of X can get a red Päckli against Y only if Y's points ≥ X's points.
4. Duel with stake 3: the winner's personal and family points +3, the loser's family −3, the loser's personal points unchanged; a family can go negative.
5. A tie between families → a duel is allowed in both directions.
6. Player A plays every member of family F once → F shows "Runde 2" and all members become available again; a late arrival in F has to be played first.
7. A busy player cannot be challenged; requests expire after 120 s; declined, expired and cancelled requests don't count.
8. Send back → same color and value, new content, only once.
9. Dead-phone accept on the challenger's phone works.
10. Double-tapping "Geschafft" / "Ich habe verloren" changes points only once.
11. "Tschüss" → the player vanishes from lists and the top 5, the family keeps the points, and the hat moves on if needed.
12. Hat changes only when someone strictly overtakes the holder; a feed event appears.
13. Countdown: new requests are blocked at once; open encounters can still finish; FAMILIENRUNDE starts automatically at 0.
14. Familienrunde results → FINISHED; open encounters auto-aborted; the finale reveal steps through on the TV with points.
15. Lock the phone for 5 minutes, unlock → the app re-syncs and shows a pending request.
16. Hiding a feed line removes it from the TV within ~2 s.
17. The TV never shows points before FINISHED.
## 11. Out of scope for v1
 
Push notifications · photo slideshow · throne · pause button · scanning other players' cards · secret flags · live events (double points) · more than one Familienrunde · scoreboard freeze.
 
## 12. Open points
 
- Päckli pool content and values (next step, separate from coding).
- The Familienrunde format (offline; only its point table matters to the app).
- Final family color list (must match the glow bracelets you buy; no red/green).
- Tie for the overall win (family or individual): currently shared.
- Hosting choice (decide in the coding chat).