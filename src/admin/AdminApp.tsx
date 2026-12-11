import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AGE_GROUPS, cardUrl, familyLabel, familyPhrase, reasonText, type AgeGroup } from "../lib/format";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { FamilyBlock } from "../ui/FamilyBlock";
import { QrCode } from "../ui/QrCode";
import { Screen, Title } from "../ui/Screen";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { EncountersPanel } from "./EncountersPanel";
import { FamiliesPanel } from "./FamiliesPanel";
import { FeedbackPanel } from "./FeedbackPanel";
import { FeedPanel } from "./FeedPanel";
import { GamePanel } from "./GamePanel";
import { PaeckliPanel } from "./PaeckliPanel";
import { PhotosPanel } from "./PhotosPanel";
import { PlayersPanel } from "./PlayersPanel";
import { ToolsPanel } from "./ToolsPanel";
import { useAdmin } from "./useAdmin";

const inputClass =
  "min-h-12 rounded-xl border-2 border-cream/40 bg-pine-light px-3 text-lg text-cream outline-none focus:border-gold";

const TABS = [
  { key: "uebersicht", label: "Übersicht" },
  { key: "spieler", label: "Spieler" },
  { key: "begegnungen", label: "Begegnungen" },
  { key: "feed", label: "Feed" },
  { key: "paeckli", label: "Päckli" },
  { key: "karten", label: "Karten" },
  { key: "analytik", label: "Analytik" },
  { key: "fotos", label: "Fotos" },
  { key: "feedback", label: "Feedback" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** `/admin` (§10.8): login, then tabs Übersicht · Spieler · Begegnungen · Feed · Päckli · Karten. */
export function AdminApp() {
  const admin = useAdmin();
  const [params, setParams] = useSearchParams();
  const tab: TabKey = TABS.some((t) => t.key === params.get("tab")) ? (params.get("tab") as TabKey) : "uebersicht";

  if (admin.status === "loading") {
    return (
      <Screen>
        <p>Wird geladen …</p>
      </Screen>
    );
  }
  if (!admin.token) return <Login onLogin={admin.save} />;
  const token = admin.token;

  return (
    <div className="min-h-dvh bg-pine-deep">
    <main
      className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-4 px-4"
      style={{ paddingTop: "max(1rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
    >
      <div className="flex items-center justify-between gap-4">
        <Title>Admin</Title>
        <button className="min-h-12 rounded-xl px-4 underline" onClick={() => admin.save(undefined)}>
          Abmelden
        </button>
      </div>
      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key }, { replace: true })}
            aria-current={tab === t.key ? "page" : undefined}
            className={`min-h-11 rounded-md px-3 text-sm font-bold ${tab === t.key ? "bg-gold text-pine-deep" : "border border-cream/20 hover:bg-cream/10"}`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "uebersicht" && (
        <>
          <GamePanel adminToken={token} />
          <ToolsPanel adminToken={token} />
        </>
      )}
      {tab === "spieler" && (
        <>
          <AddPlayer adminToken={token} />
          <PlayersPanel adminToken={token} />
          <FamiliesPanel adminToken={token} />
        </>
      )}
      {tab === "begegnungen" && <EncountersPanel adminToken={token} />}
      {tab === "feed" && <FeedPanel adminToken={token} />}
      {tab === "paeckli" && <PaeckliPanel adminToken={token} />}
      {tab === "karten" && <Cards adminToken={token} />}
      {tab === "analytik" && <AnalyticsPanel adminToken={token} />}
      {tab === "fotos" && <PhotosPanel adminToken={token} />}
      {tab === "feedback" && <FeedbackPanel adminToken={token} />}
    </main>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const login = useMutation(api.admin.login);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await login({ password });
      if (result.ok) onLogin(result.adminToken);
      else setError(reasonText(result.reason));
    } catch {
      setError(reasonText("unknown"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <Title>Admin</Title>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="font-semibold">Passwort</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className={inputClass}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" pending={pending} disabled={!password}>
          Anmelden
        </Button>
      </form>
    </Screen>
  );
}

function Cards({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.cards.listForPrint, { adminToken });
  const generate = useMutation(api.cards.generate);
  const deleteBatch = useMutation(api.cards.deleteBatch);
  const [count, setCount] = useState("35");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [toDelete, setToDelete] = useState<{ batch: number; total: number; claimed: number } | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    setPending(true);
    try {
      const result = await deleteBatch({ adminToken, batch: toDelete.batch });
      setMessage(
        result.ok
          ? `Stapel ${toDelete.batch}: ${result.deleted} Karten gelöscht` +
              (result.keptClaimed > 0 ? `, ${result.keptClaimed} vergebene behalten.` : ".")
          : reasonText(result.reason),
      );
    } catch {
      setMessage(reasonText("unknown"));
    } finally {
      setPending(false);
      setToDelete(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      const result = await generate({ adminToken, count: Number(count) });
      setMessage(result.ok ? `${result.count} Karten erzeugt (Stapel ${result.batch}).` : reasonText(result.reason));
    } catch {
      setMessage(reasonText("unknown"));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-cream/15 bg-pine-deep/70 p-4">
      <h2 className="text-xl font-bold">Karten</h2>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex items-center gap-3">
          <span>Anzahl</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className={`${inputClass} w-28`}
          />
        </label>
        <Button type="submit" pending={pending}>
          Karten erzeugen
        </Button>
      </form>
      {message && <p role="status">{message}</p>}

      {data && data.batches.length > 0 && (
        <ul className="flex flex-col gap-2">
          {data.batches.map((b) => (
            <li key={b.batch} className="flex flex-wrap items-center gap-2">
              <span className="flex-1">
                Stapel {b.batch}: {b.total} Karten, {b.claimed} vergeben
              </span>
              <Link
                to={`/admin/print?batch=${b.batch}`}
                className="flex min-h-12 items-center rounded-xl bg-cream px-4 font-bold text-pine"
              >
                Druckansicht
              </Link>
              <button
                onClick={() => setToDelete(b)}
                disabled={pending || b.claimed === b.total}
                className="min-h-12 rounded-xl border-2 border-cream/40 px-4 font-bold disabled:opacity-40"
              >
                Löschen
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && !data.baseUrl && (
        <p className="text-base text-cream/80">
          PUBLIC_BASE_URL ist nicht gesetzt. Die QR-Codes zeigen auf {window.location.origin}.
        </p>
      )}
      {toDelete && (
        <ConfirmDialog
          title={`Stapel ${toDelete.batch} löschen?`}
          confirmLabel="Ja, löschen"
          pending={pending}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        >
          <p className="text-xl">
            {toDelete.total - toDelete.claimed} unbenutzte Karten werden gelöscht. Schon gedruckte Karten aus diesem
            Stapel funktionieren danach nicht mehr.
          </p>
          {toDelete.claimed > 0 && (
            <p className="text-xl">
              {toDelete.claimed} {toDelete.claimed === 1 ? "Karte ist" : "Karten sind"} schon vergeben und{" "}
              {toDelete.claimed === 1 ? "bleibt" : "bleiben"} erhalten.
            </p>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}

type Added = { playerName: string; cardToken: string; baseUrl: string | null; family: { name: string; colorKey: string } };

function AddPlayer({ adminToken }: { adminToken: string }) {
  const families = useQuery(api.admin.families, { adminToken });
  const addPlayer = useMutation(api.admin.addPlayer);
  const [name, setName] = useState("");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("30-49");
  const [familyId, setFamilyId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await addPlayer({
        adminToken,
        name,
        ageGroup,
        familyId: familyId ? (familyId as Id<"families">) : undefined,
      });
      if (result.ok) {
        setAdded(result);
        setName("");
      } else {
        setError(reasonText(result.reason));
      }
    } catch {
      setError(reasonText("unknown"));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-cream/15 bg-pine-deep/70 p-4">
      <h2 className="text-xl font-bold">Spieler hinzufügen</h2>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Vorname"
          maxLength={20}
          autoComplete="off"
          autoCapitalize="words"
          className={inputClass}
        />
        <select value={ageGroup} onChange={(e) => setAgeGroup(e.target.value as AgeGroup)} className={inputClass}>
          {AGE_GROUPS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        <select value={familyId} onChange={(e) => setFamilyId(e.target.value)} className={inputClass}>
          <option value="">Familie automatisch zuteilen</option>
          {families?.families.map((f) => (
            <option key={f.familyId} value={f.familyId}>
              {familyLabel(f.name)}
            </option>
          ))}
        </select>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" pending={pending} disabled={!name.trim()}>
          Hinzufügen
        </Button>
      </form>

      {added && (
        <div className="flex flex-col gap-3">
          <FamilyBlock colorKey={added.family.colorKey}>
            <p className="text-xl font-bold">
              {added.playerName} ist in {familyPhrase(added.family.name)}
            </p>
          </FamilyBlock>
          <p>Mit dem Handy von {added.playerName} scannen:</p>
          <div className="rounded-2xl bg-white p-4">
            <QrCode value={cardUrl(added.baseUrl, added.cardToken)} className="mx-auto aspect-square w-full max-w-64" />
          </div>
          <p className="break-all text-base">{cardUrl(added.baseUrl, added.cardToken)}</p>
        </div>
      )}
    </section>
  );
}
