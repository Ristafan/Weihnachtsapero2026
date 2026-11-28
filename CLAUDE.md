# Die Weihnachtsfamilien

Party game web app for a private Christmas apéro on Sat 12 Dec 2026 (~25 guests, two generations).
Guests scan a printed QR card, join a fictional "family" and challenge members of other families on their phones.

- Requirements (source of truth): `docs/app-requirements.md`
- Architecture and build plan: `docs/solution-design.md`
- If code and docs disagree, flag it; don't silently pick one.

## Stack
- Backend: Convex (`convex/`): schema, queries, mutations, scheduled functions. No other server.
- Frontend: React + TypeScript + Vite + React Router + Tailwind CSS v4 (`src/`), static SPA on Vercel.
- Tests: vitest + convex-test (`tests/`).

## Commands
- `npx convex dev`: backend watcher (dev deployment), run in its own terminal
- `npx vite --host`: frontend dev server
- `npx convex dev --once`: one-off push + typecheck of `convex/`
- `npm run build`: typecheck + production build
- `npm test`: tests

## Non-negotiable rules
- **Server-side rules only.** Every rule (eligibility, round rule, duel permission, scoring, phases, one open encounter per player) is enforced in Convex mutations. The client is never trusted; UI checks are only for display.
- **Points change only through `addPoints()`** in `convex/lib/points.ts` (ledger row + cached totals + duel unlock + hat update, one transaction).
- **Encounter state changes only in `convex/encounters.ts`.** Every mutation checks the current state first and is idempotent (a double tap returns `{ ok: false, reason }`, no error, no second effect).
- **Queries never use `Date.now()` for decisions.** Expiry and phase changes are state written by scheduled mutations.
- **Hidden data stays on the server.** The TV query returns no points before phase FINISHED. Phones never receive other families' or other players' points.
- Player functions take `sessionToken`, admin functions take `adminToken`; resolve them with `requirePlayer` / `requireAdmin` from `convex/lib/auth.ts`.

## Language and style
- All UI text in **German, Swiss spelling: "ss", never "ß"**. Short sentences, no icon-only buttons.
- Code, identifiers, comments and commit messages in **English**.
- Mobile-first: tap targets ≥ 48 px, body text ≥ 18 px, inputs ≥ 16 px, `dvh` heights, safe-area insets, no hover-only states.
- Confirmation dialogs (own component, never `alert`/`confirm`) for destructive actions: Tschüss, Ich habe verloren, phase changes, reset.
- Family colors never use red or green (reserved for Päckli).

## Workflow
- `main` = production (auto-deploys to Vercel + Convex prod). Work on feature branches; previews use the Convex dev deployment.
- Commit `convex/_generated/`. Never commit `.env.local` or secrets.
- Keep `scripts/*.sh` with LF line endings (see `.gitattributes`).
- After changes in `convex/`: run the tests and `npx convex dev --once` before committing.