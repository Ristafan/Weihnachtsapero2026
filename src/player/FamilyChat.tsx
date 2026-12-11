import { usePaginatedQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLayoutEffect, useRef } from "react";
import { api } from "../../convex/_generated/api";
import { familyColor } from "../lib/format";
import { Animal } from "../ui/Animal";

export type FeedItem = FunctionReturnType<typeof api.players.familyFeed>["page"][number];

/** Feed rows read per page; family filtering happens after reading. */
const PAGE_SIZE = 60;
/** Within this many px of the bottom counts as "reading the newest". */
const STICKY_PX = 80;

const time = (ms: number) => new Date(ms).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

/**
 * FR-20 as a messenger chat: whoever triggered an event "sent" it. Own
 * messages on the right, others on the left with their character, game-wide
 * events as small system lines.
 */
export function FamilyChat({ feed }: { feed: FeedItem[] }) {
  if (feed.length === 0) {
    return <p className="py-4 text-center text-base opacity-70">Noch ist es ruhig. Fordert jemanden heraus!</p>;
  }
  return (
    <ol className="flex flex-col gap-1.5" aria-label="Was bei euch läuft">
      {feed.map((m, i) => {
        const prev = feed[i - 1];
        const sameSender = !!m.actor && prev?.actor?.playerId === m.actor.playerId;

        if (!m.actor) {
          return (
            <li key={m.feedId} className="my-1.5 flex justify-center">
              <span className="max-w-[90%] rounded-full bg-cream/10 px-3 py-1 text-center text-sm leading-snug text-cream/85">
                {m.text} <span className="tabular opacity-60">· {time(m.createdAt)}</span>
              </span>
            </li>
          );
        }

        if (m.actor.isMe) {
          return (
            <li key={m.feedId} className={`flex justify-end ${sameSender ? "" : "mt-2"}`}>
              <div className="max-w-[82%] rounded-2xl rounded-br-md bg-gold px-3.5 py-2 text-pine-deep shadow-sm">
                <p className="text-base leading-snug">{m.text}</p>
                <p className="tabular mt-0.5 text-right text-[11px] font-semibold opacity-60">{time(m.createdAt)}</p>
              </div>
            </li>
          );
        }

        const color = familyColor(m.actor.colorKey);
        return (
          <li key={m.feedId} className={`flex items-end gap-2 ${sameSender ? "" : "mt-2"}`}>
            <div className="w-9 shrink-0">
              {!sameSender && (
                <div className="flex h-9 w-9 items-end justify-center overflow-hidden rounded-full bg-pine-raised">
                  <Animal seed={m.actor.playerId} sweater={color.hex} size={32} bust photoUrl={m.actor.photoUrl} age={m.actor.ageGroup} />
                </div>
              )}
            </div>
            <div className="max-w-[78%] rounded-2xl rounded-bl-md border border-cream/10 bg-pine-raised px-3.5 py-2">
              {!sameSender && (
                <p className="mb-0.5 flex items-center gap-1.5 text-xs font-bold">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color.hex }} />
                  {m.actor.name}
                </p>
              )}
              <p className="text-base leading-snug">{m.text}</p>
              <p className="tabular mt-0.5 text-right text-[11px] opacity-55">{time(m.createdAt)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * FR-20: the whole family chat in a scrollable box. Opens at the newest
 * message; "Ältere Nachrichten laden" at the top fetches the next page and
 * keeps the reading position. New messages scroll into view only if the
 * reader is already at the bottom.
 */
export function FamilyFeed({ sessionToken, preview }: { sessionToken: string; preview?: FeedItem[] }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.players.familyFeed,
    preview ? "skip" : { sessionToken },
    { initialNumItems: PAGE_SIZE },
  );
  const feed = preview ?? [...results].reverse(); // oldest first, like a chat
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<{ newest?: string; oldest?: string; height: number; atBottom: boolean }>({ height: 0, atBottom: true });

  const newest = feed.at(-1)?.feedId;
  const oldest = feed[0]?.feedId;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const prev = last.current;
    if (prev.newest === undefined || (newest !== prev.newest && prev.atBottom)) {
      el.scrollTop = el.scrollHeight; // first load, or a new message while at the bottom
    } else if (oldest !== prev.oldest && newest === prev.newest) {
      el.scrollTop += el.scrollHeight - prev.height; // older messages added above: stay in place
    }
    last.current = { newest, oldest, height: el.scrollHeight, atBottom: el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_PX };
  }, [newest, oldest]);

  const onScroll = () => {
    const el = box.current;
    if (el) last.current.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < STICKY_PX;
  };

  if (!preview && status === "LoadingFirstPage") return <p className="py-4 text-center text-base opacity-70">Wird geladen …</p>;

  return (
    <div ref={box} onScroll={onScroll} className="-mx-1 max-h-[60dvh] overflow-y-auto overscroll-contain px-1">
      {(status === "CanLoadMore" || status === "LoadingMore") && !preview && (
        <div className="flex justify-center pb-2">
          <button
            onClick={() => loadMore(PAGE_SIZE)}
            disabled={status === "LoadingMore"}
            className="min-h-12 rounded-full bg-cream/10 px-4 text-base font-bold active:bg-cream/20 disabled:opacity-50"
          >
            {status === "LoadingMore" ? "Lädt …" : "Ältere Nachrichten laden"}
          </button>
        </div>
      )}
      <FamilyChat feed={feed} />
    </div>
  );
}
