import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import {
  FEEDBACK_ANSWER_MAX,
  FEEDBACK_NAME_MAX,
  OPEN_QUESTIONS,
  SCALE,
  SCALE_QUESTIONS,
} from "../../convex/lib/feedbackQuestions";
import { reasonText } from "../lib/format";
import { Button } from "../ui/Button";
import { Brand, Screen, Title } from "../ui/Screen";
import { Notice, Section } from "../ui/Section";

const fieldClass =
  "w-full rounded-xl border-2 border-cream/40 bg-pine-light px-3 py-3 text-lg text-cream outline-none focus:border-gold";

/** Random id per form; crypto.randomUUID needs a secure context (not plain-http LAN dev). */
function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** `/feedback` (FR-61): anonymous feedback on the evening, every question optional. */
export function FeedbackPage() {
  const submit = useMutation(api.feedback.submit);
  const [clientId, setClientId] = useState(newClientId);
  const [name, setName] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const filled = Object.keys(ratings).length > 0 || Object.values(answers).some((a) => a.trim());

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!filled) {
      setError(reasonText("feedback_empty"));
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await submit({ clientId, name, ratings, answers });
      if (result.ok) {
        setSent(true);
        window.scrollTo({ top: 0 });
      } else setError(reasonText(result.reason));
    } catch {
      setError("Keine Verbindung. Bitte nochmals versuchen.");
    } finally {
      setPending(false);
    }
  }

  function again() {
    setClientId(newClientId());
    setName("");
    setRatings({});
    setAnswers({});
    setSent(false);
    window.scrollTo({ top: 0 });
  }

  if (sent) {
    return (
      <Screen>
        <Brand />
        <div className="my-auto flex flex-col gap-5">
          <Title>Herzlichen Dank!</Title>
          <p className="text-xl leading-snug">Dein Feedback ist angekommen. Es hilft uns, das nächste Fest noch schöner zu machen.</p>
          <Button variant="ghost" onClick={again}>
            Noch ein Feedback geben
          </Button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <Brand />
      <Title>Wie war der Abend?</Title>
      <p className="text-lg leading-snug">
        Alle Fragen sind freiwillig. Beantworte nur, was du möchtest. Dein Feedback ist anonym, ausser du schreibst deinen Namen
        dazu.
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <Section label="Dein Name (freiwillig)">
          <input
            type="text"
            autoComplete="name"
            maxLength={FEEDBACK_NAME_MAX}
            placeholder="Leer lassen für anonym"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${fieldClass} min-h-12`}
          />
        </Section>

        <h2 className="mt-2 text-2xl font-extrabold tracking-tight">Wie sehr trifft das zu?</h2>
        {SCALE_QUESTIONS.map((q, i) => (
          <Section key={q.key}>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-lg font-bold leading-snug">
                {i + 1}. {q.text}
              </legend>
              <div className="flex flex-col gap-2">
                {SCALE.map((s) => {
                  const selected = ratings[q.key] === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setRatings((r) => {
                          const next = { ...r };
                          if (selected) delete next[q.key];
                          else next[q.key] = s.value;
                          return next;
                        })
                      }
                      className={`min-h-12 rounded-xl px-4 text-left text-lg font-semibold transition ${
                        selected ? "bg-gold text-pine-deep" : "ring-1 ring-inset ring-cream/30 active:bg-cream/10"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
              {ratings[q.key] !== undefined && <p className="text-base opacity-70">Nochmals tippen entfernt die Antwort.</p>}
            </fieldset>
          </Section>
        ))}

        <h2 className="mt-2 text-2xl font-extrabold tracking-tight">In deinen Worten</h2>
        {OPEN_QUESTIONS.map((q) => (
          <Section key={q.key}>
            <label className="flex flex-col gap-3">
              <span className="text-lg font-bold leading-snug">{q.text}</span>
              <textarea
                rows={3}
                maxLength={FEEDBACK_ANSWER_MAX}
                value={answers[q.key] ?? ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
                className={fieldClass}
              />
            </label>
          </Section>
        ))}

        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" pending={pending}>
          Feedback senden
        </Button>
      </form>
    </Screen>
  );
}
