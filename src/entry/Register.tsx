import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { AGE_GROUPS, reasonText, type AgeGroup } from "../lib/format";
import { setSessionToken } from "../lib/session";
import { Button } from "../ui/Button";
import { Brand, Title } from "../ui/Screen";
import { Notice } from "../ui/Section";
import { PrivacyNotice } from "../privacy/PrivacyNotice";

export type Registered = { playerId: string; playerName: string; family: { name: string; colorKey: string } };

/** FR-7: first name + age group → FR-8 assignment on the server. */
export function Register({ cardToken, onDone }: { cardToken: string; onDone: (r: Registered) => void }) {
  const register = useMutation(api.players.register);
  const [name, setName] = useState("");
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ageGroup || !accepted || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await register({ cardToken, name, ageGroup, privacyAccepted: accepted });
      if (result.ok) {
        setSessionToken(result.sessionToken);
        onDone(result);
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
    <form onSubmit={submit} className="flex flex-1 flex-col gap-6">
      <Brand />
      <div>
        <Title>Willkommen!</Title>
        <p className="mt-2 text-xl opacity-85">Zwei kurze Fragen, dann bist du in einer Familie.</p>
      </div>

      <label className="flex flex-col gap-2">
        <span className="eyebrow">Dein Vorname</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          placeholder="z. B. Anna"
          className="font-display min-h-16 rounded-xl border-2 border-cream/20 bg-pine-light px-4 text-2xl font-bold text-cream outline-none placeholder:font-normal placeholder:text-cream/35 focus:border-gold"
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="eyebrow mb-2">Wie alt bist du?</legend>
        <div className="grid grid-cols-3 gap-2">
          {AGE_GROUPS.map((g) => (
            <button
              key={g.value}
              type="button"
              onClick={() => setAgeGroup(g.value)}
              aria-pressed={ageGroup === g.value}
              className={`font-display min-h-16 rounded-xl text-xl font-bold transition ${
                ageGroup === g.value
                  ? "bg-gold text-pine-deep shadow-[0_2px_0_0_#8f7215]"
                  : "bg-pine-light text-cream ring-1 ring-inset ring-cream/15 active:bg-pine-raised"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* FR-3a: the notice can be opened, it doesn't have to be; accepting is required. */}
      <div className="flex flex-col gap-3">
        <label className="flex items-start gap-3 text-lg leading-snug">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-7 w-7 shrink-0 accent-gold"
          />
          <span>
            Ich bin einverstanden, dass mein Vorname, meine Altersgruppe und meine Spieldaten für das Spiel gespeichert werden.
          </span>
        </label>
        <button
          type="button"
          aria-expanded={showPrivacy}
          onClick={() => setShowPrivacy((s) => !s)}
          className="min-h-12 self-start text-lg font-bold text-gold-soft underline underline-offset-4"
        >
          {showPrivacy ? "Datenschutzhinweis schliessen" : "Datenschutzhinweis lesen"}
        </button>
        {showPrivacy && (
          <div className="card p-4">
            <PrivacyNotice />
            <button
              type="button"
              onClick={() => setShowPrivacy(false)}
              className="mt-4 min-h-12 text-lg font-bold text-gold-soft underline underline-offset-4"
            >
              Datenschutzhinweis schliessen
            </button>
          </div>
        )}
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="mt-auto">
        <Button type="submit" pending={pending} disabled={!name.trim() || !ageGroup || !accepted}>
          Mitspielen
        </Button>
        {name.trim() && ageGroup && !accepted && (
          <p className="mt-2 text-center text-base opacity-80">Bestätige zuerst den Datenschutzhinweis.</p>
        )}
      </div>
    </form>
  );
}
