import { familyColor } from "../lib/format";
import { Animal } from "../ui/Animal";
import type { Me } from "./PlayerApp";

const time = (ms: number) => new Date(ms).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

/**
 * FR-20 as a messenger chat: whoever triggered an event "sent" it. Own
 * messages on the right, others on the left with their character, game-wide
 * events as small system lines.
 */
export function FamilyChat({ feed }: { feed: Me["feed"] }) {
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
                  <Animal seed={m.actor.playerId} sweater={color.hex} size={32} bust photoUrl={m.actor.photoUrl} />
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
