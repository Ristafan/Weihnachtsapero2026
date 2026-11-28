import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useRun } from "../lib/useRun";
import { clockTime, panelClass, smallButton } from "./styles";

/** FR-52: every feed event incl. hidden ones, with a hide/unhide toggle (FR-41). */
export function FeedPanel({ adminToken }: { adminToken: string }) {
  const feed = useQuery(api.admin.feed, { adminToken });
  const setHidden = useMutation(api.admin.setFeedHidden);
  const { run, pending, error } = useRun();
  if (!feed) return null;
  return (
    <section className={panelClass}>
      <h2 className="text-2xl font-bold">Feed</h2>
      {error && <p role="alert">{error}</p>}
      {feed.length === 0 && <p className="opacity-80">Noch keine Einträge.</p>}
      <ul className="flex flex-col gap-2">
        {feed.map((f) => (
          <li key={f.feedId} className={`flex items-center gap-3 rounded-xl bg-pine p-3 ${f.hidden ? "opacity-50" : ""}`}>
            <span className="flex-1">
              <span className="opacity-80">{clockTime(f.createdAt)}</span> {f.text}
              {f.hidden && " (ausgeblendet)"}
            </span>
            <button
              className={smallButton}
              disabled={pending}
              onClick={() => run(() => setHidden({ adminToken, feedId: f.feedId, hidden: !f.hidden }))}
            >
              {f.hidden ? "Einblenden" : "Ausblenden"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
