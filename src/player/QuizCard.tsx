import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { familyColor, familyLabel } from "../lib/format";
import { Section } from "../ui/Section";

/**
 * FR-44a: the ten quiz questions on the phone (for families who can't see the
 * TV), shown once games 1 and 2 of the Familienrunde are entered. Answers the
 * admin has revealed on the TV appear here too.
 */
export function QuizCard({ sessionToken }: { sessionToken: string }) {
  const quiz = useQuery(api.quiz.forPlayer, { sessionToken });
  if (!quiz) return null;
  return (
    <Section label="Das grosse Quiz">
      <p className="text-base opacity-85">
        {quiz.step === 0 ? "Ratet mit eurer Familie. Die Auflösung kommt auf dem Fernseher." : `Auflösung läuft: ${quiz.step} von ${quiz.questions.length}`}
      </p>
      <ol className="mt-2 flex flex-col gap-2">
        {quiz.questions.map((q, i) => (
          <li key={q.key} className={`rounded-xl px-3 py-2 ${q.answer ? "bg-gold/15 ring-1 ring-gold/60" : "bg-cream/5"}`}>
            <p className="text-base font-semibold leading-snug">
              <span className="tabular mr-1.5 font-extrabold text-gold">{i + 1}.</span>
              {q.question}
            </p>
            {q.answer && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {q.answer.winners.length === 0 ? (
                  <span className="font-bold">Niemand</span>
                ) : (
                  q.answer.winners.map((group, g) => (
                    <span key={g} className="flex flex-wrap items-center gap-1">
                      {g > 0 && <span className="px-1 text-sm opacity-70">und</span>}
                      {group.map((f, j) => (
                        <span key={f.familyId} className="flex items-center gap-1">
                          {j > 0 && <span className="font-bold">+</span>}
                          <span
                            className="rounded-md px-2 py-0.5 text-sm font-bold"
                            style={{ backgroundColor: familyColor(f.colorKey).hex, color: familyColor(f.colorKey).fg }}
                          >
                            {familyLabel(f.name)}
                          </span>
                        </span>
                      ))}
                    </span>
                  ))
                )}
                {q.answer.detail && <span className="w-full text-sm opacity-80">{q.answer.detail}</span>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}
