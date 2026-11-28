import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { AGE_GROUPS, reasonText, type AgeGroup } from "../lib/format";
import { setSessionToken } from "../lib/session";
import { Button } from "../ui/Button";
import { Brand, Title } from "../ui/Screen";
import { Notice } from "../ui/Section";

export type Registered = { playerId: string; playerName: string; family: { name: string; colorKey: string } };

/** FR-7: first name + age group → FR-8 assignment on the server. */
export function Register({ cardToken, onDone }: { cardToken: string; onDone: (r: Registered) => void }) {
  const register = useMutation(api.players.register);
  const [name, setName] = useState("");
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ageGroup || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await register({ cardToken, name, ageGroup });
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

      {error && <Notice tone="error">{error}</Notice>}

      <div className="mt-auto">
        <Button type="submit" pending={pending} disabled={!name.trim() || !ageGroup}>
          Mitspielen
        </Button>
      </div>
    </form>
  );
}
