// Load test (solution design §12): N simulated players against a Convex
// deployment (use DEV, never prod). Each registers on a fresh card, then
// challenges, accepts, declines and plays at random. Afterwards it checks:
//   - no player is in more than one open encounter (and openEncounterId agrees),
//   - ledger sums equal the cached totals for every player and family,
//   - tv.state contains no points before FINISHED.
//
// Usage (Node 22.18+ runs TypeScript directly):
//   ADMIN_PASSWORD=… node scripts/loadtest.ts --yes [--players 35] [--minutes 10] [--reset] [--url https://….convex.cloud]
// The URL defaults to VITE_CONVEX_URL from .env.local (the dev deployment).
// --reset wipes the game first (players, encounters, points, feed). Without it
// the game must be in LOBBY or RUNNING, and the test players are added to it.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ConvexClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import type { Id } from "../convex/_generated/dataModel.d.ts";
import sample from "./paeckli.sample.json" with { type: "json" };

const { values: opts } = parseArgs({
  options: {
    yes: { type: "boolean", default: false },
    reset: { type: "boolean", default: false },
    players: { type: "string", default: "35" },
    minutes: { type: "string", default: "10" },
    url: { type: "string" },
  },
});

function devUrlFromEnvFile(): string | undefined {
  try {
    const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("VITE_CONVEX_URL="));
    return line?.slice("VITE_CONVEX_URL=".length).trim();
  } catch {
    return undefined;
  }
}

const url = opts.url ?? devUrlFromEnvFile();
const password = process.env.ADMIN_PASSWORD;
const playerCount = Number(opts.players);
const durationMs = Number(opts.minutes) * 60_000;

if (!url || !password) {
  console.error("Need a deployment URL (--url or VITE_CONVEX_URL in .env.local) and ADMIN_PASSWORD in the environment.");
  process.exit(1);
}
if (!opts.yes) {
  console.error(`This writes ${playerCount} test players to ${url}${opts.reset ? " after RESETTING the game" : ""}.`);
  console.error("Use a dev deployment only. Re-run with --yes to continue.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Metrics

const latencies: number[] = [];
const outcomes = new Map<string, number>();
let thrown = 0;
const count = (key: string) => outcomes.set(key, (outcomes.get(key) ?? 0) + 1);

async function timed<T>(fn: () => Promise<T>): Promise<T | null> {
  const start = performance.now();
  try {
    return await fn();
  } catch (e) {
    thrown++;
    if (thrown <= 5) console.warn("call failed:", e instanceof Error ? e.message : e);
    return null;
  } finally {
    latencies.push(performance.now() - start);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// ---------------------------------------------------------------------------
// Setup

const admin = new ConvexClient(url);
const login = await admin.mutation(api.admin.login, { password });
if (!login.ok) throw new Error(`Admin login failed: ${login.reason}`);
const adminToken = login.adminToken;

if (opts.reset) await admin.mutation(api.game.reset, { adminToken, confirm: "RESET" });
const status = await admin.query(api.game.status, {});
if (status.phase !== "LOBBY" && status.phase !== "RUNNING") {
  throw new Error(`Game is in ${status.phase}; use --reset or start from LOBBY/RUNNING.`);
}

const pool = await admin.query(api.paeckli.list, { adminToken });
if (pool.filter((p) => p.enabled).length < 6) {
  const imported = await admin.mutation(api.paeckli.importJson, { adminToken, paeckli: sample as never });
  console.log("Imported sample Päckli:", imported);
}

const generated = await admin.mutation(api.cards.generate, { adminToken, count: playerCount });
if (!generated.ok) throw new Error(`Card generation failed: ${generated.reason}`);
const batch = await admin.query(api.cards.listForPrint, { adminToken, batch: generated.batch });
const cardTokens = batch.cards.map((c) => c.token);

const ageGroups = ["u30", "30-49", "50plus"] as const;
const runId = Math.random().toString(36).slice(2, 6);

type Bot = { name: string; client: ConvexClient; token: string };
const bots: Bot[] = [];
console.log(`Registering ${playerCount} players on ${url} …`);
await Promise.all(
  cardTokens.map(async (cardToken, i) => {
    const client = new ConvexClient(url);
    const name = `Last${runId}-${i + 1}`;
    const result = await timed(() => client.mutation(api.players.register, { cardToken, name, ageGroup: pick([...ageGroups]), privacyAccepted: true }));
    if (result?.ok) bots.push({ name, client, token: result.sessionToken });
    else console.warn(`register ${name} failed`, result);
  }),
);
console.log(`${bots.length} registered.`);

if (status.phase === "LOBBY") await admin.mutation(api.game.start, { adminToken });

// ---------------------------------------------------------------------------
// Play

const stopAt = Date.now() + durationMs;

async function step(bot: Bot) {
  const mine = await timed(() => bot.client.query(api.encounters.mine, { sessionToken: bot.token }));
  const open = mine?.open;
  const args = open ? { sessionToken: bot.token, encounterId: open.encounterId } : null;

  if (open && args && open.state === "PENDING" && open.role === "target") {
    const r = Math.random() < 0.8 ? await timed(() => bot.client.mutation(api.encounters.accept, args)) : await timed(() => bot.client.mutation(api.encounters.decline, args));
    count(r?.ok ? "answered" : `answer:${r?.reason}`);
    return;
  }
  if (open && args && open.state === "PENDING" && open.role === "challenger") {
    const roll = Math.random();
    if (roll < 0.1) {
      const r = await timed(() => bot.client.mutation(api.encounters.cancel, args));
      count(r?.ok ? "cancelled" : `cancel:${r?.reason}`);
    } else if (roll < 0.2) {
      const r = await timed(() => bot.client.mutation(api.encounters.acceptOnBehalf, args));
      count(r?.ok ? "accepted_on_behalf" : `onBehalf:${r?.reason}`);
    }
    return;
  }
  if (open && args && open.state === "ACTIVE") {
    const roll = Math.random();
    if (roll < 0.05 && !open.sentBack) {
      const r = await timed(() => bot.client.mutation(api.encounters.sendBack, args));
      count(r?.ok ? "sent_back" : `sendBack:${r?.reason}`);
    } else if (roll < 0.1) {
      const r = await timed(() => bot.client.mutation(api.encounters.abort, args));
      count(r?.ok ? "abort_vote" : `abort:${r?.reason}`);
    } else if (open.paeckli.color === "green") {
      // Double taps on purpose: only one may count (acceptance 10).
      const answer = open.paeckli.requiresAnswer ? "Lasttest" : undefined;
      const result = { ...args, success: Math.random() < 0.8, answer };
      const [r] = await Promise.all([
        timed(() => bot.client.mutation(api.encounters.greenResult, result)),
        timed(() => bot.client.mutation(api.encounters.greenResult, result)),
      ]);
      count(r?.ok ? "green_done" : `green:${r?.reason}`);
    } else {
      const r = await timed(() => bot.client.mutation(api.encounters.iLost, args));
      count(r?.ok ? "red_done" : `red:${r?.reason}`);
    }
    return;
  }

  // Free: challenge someone available.
  const list = await timed(() => bot.client.query(api.challenge.list, { sessionToken: bot.token }));
  if (!list?.canChallenge) return;
  const candidates = list.families.flatMap((f) => f.members.filter((m) => m.state === "available"));
  if (candidates.length === 0) return;
  const target = pick(candidates);
  const offer = await timed(() => bot.client.mutation(api.challenge.createOffer, { sessionToken: bot.token, targetId: target.playerId as Id<"players"> }));
  if (!offer?.ok) {
    count(`offer:${offer?.reason}`);
    return;
  }
  const r = await timed(() =>
    bot.client.mutation(api.encounters.request, { sessionToken: bot.token, offerId: offer.offerId, paeckliId: pick(offer.paeckli).paeckliId }),
  );
  count(r?.ok ? "requested" : `request:${r?.reason}`);
}

console.log(`Playing for ${opts.minutes} min …`);
const progress = setInterval(() => {
  const done = (outcomes.get("green_done") ?? 0) + (outcomes.get("red_done") ?? 0);
  console.log(`  ${Math.round((stopAt - Date.now()) / 1000)} s left · ${done} results · ${latencies.length} calls · ${thrown} thrown`);
}, 30_000);
await Promise.all(
  bots.map(async (bot) => {
    while (Date.now() < stopAt) {
      await step(bot);
      await sleep(1000 + Math.random() * 3000);
    }
  }),
);
clearInterval(progress);

// ---------------------------------------------------------------------------
// Invariants

const data = await admin.query(api.backup.exportAll, { adminToken });
const problems: string[] = [];

for (const p of data.players) {
  if (p.status === "deleted") continue;
  const open = data.encounters.filter(
    (e) => (e.state === "PENDING" || e.state === "ACTIVE") && (e.challengerId === p._id || e.targetId === p._id),
  );
  if (open.length > 1) problems.push(`${p.name} is in ${open.length} open encounters`);
  if (open.length === 1 && p.openEncounterId !== open[0]._id) problems.push(`${p.name}: openEncounterId out of sync`);
  if (open.length === 0 && p.openEncounterId) problems.push(`${p.name}: busy flag set without an open encounter`);
  const sum = data.ledger.filter((l) => l.playerId === p._id).reduce((a, l) => a + l.delta, 0);
  if (sum !== p.points) problems.push(`${p.name}: ledger ${sum} ≠ cached ${p.points}`);
}
for (const f of data.families) {
  const sum = data.ledger.filter((l) => l.familyId === f._id).reduce((a, l) => a + l.delta, 0);
  if (sum !== f.points) problems.push(`${f.name}: ledger ${sum} ≠ cached ${f.points}`);
}
const tv = await admin.query(api.tv.state, {});
if (tv.phase !== "FINISHED" && JSON.stringify(tv).includes('"points"')) problems.push("tv.state contains points before FINISHED");

// ---------------------------------------------------------------------------
// Report

const sorted = [...latencies].sort((a, b) => a - b);
const pct = (p: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0);
console.log("\nOutcomes:", Object.fromEntries([...outcomes].sort((a, b) => b[1] - a[1])));
console.log(`Calls: ${latencies.length}, thrown: ${thrown}, latency p50 ${pct(50)} ms, p95 ${pct(95)} ms, max ${pct(100)} ms`);
console.log(problems.length === 0 ? "Invariants: all OK" : `Invariants: ${problems.length} problem(s)\n  - ${problems.join("\n  - ")}`);

for (const bot of bots) await bot.client.close();
await admin.close();
process.exit(problems.length === 0 ? 0 : 1);
