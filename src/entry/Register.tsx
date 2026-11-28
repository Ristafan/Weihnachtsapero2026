import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { AGE_GROUPS, reasonText, type AgeGroup } from "../lib/format";
import { setSessionToken } from "../lib/session";
import { Button } from "../ui/Button";
import { Title } from "../ui/Screen";

export type Registered = { playerName: string; family: { name: string; colorKey: string } };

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

  const trimmed = name.trim();
  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Title>Die Weihnachtsfamilien</Title>
      <p className="text-xl">Willkommen! Wie heisst du?</p>

      <label className="flex flex-col gap-2">
        <span className="font-semibold">Vorname</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          className="min-h-14 rounded-2xl border-2 border-cream/40 bg-pine-light px-4 text-xl text-cream outline-none focus:border-gold"
        />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">Wie alt bist du?</legend>
        {AGE_GROUPS.map((g) => (
          <button
            key={g.value}
            type="button"
            onClick={() => setAgeGroup(g.value)}
            aria-pressed={ageGroup === g.value}
            className={`min-h-16 rounded-2xl border-2 text-2xl font-bold ${
              ageGroup === g.value ? "border-gold bg-gold text-pine" : "border-cream/40 bg-pine-light text-cream"
            }`}
          >
            {g.label}
          </button>
        ))}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-2xl bg-cream px-4 py-3 text-lg font-semibold text-pine">
          {error}
        </p>
      )}

      <Button type="submit" pending={pending} disabled={!trimmed || !ageGroup}>
        Mitspielen
      </Button>
    </form>
  );
}
