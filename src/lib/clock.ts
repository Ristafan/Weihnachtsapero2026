import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";

// §8: the server is the clock. offset = serverNow + rtt/2 − Date.now().
let offset = 0;

export const serverNow = () => Date.now() + offset;

/** Syncs the offset on mount and whenever the page becomes visible again (FR-18). */
export function useClockSync() {
  const timeNow = useMutation(api.time.now);
  useEffect(() => {
    const sync = async () => {
      try {
        const sent = Date.now();
        const server = await timeNow();
        const received = Date.now();
        offset = server + (received - sent) / 2 - received;
      } catch {
        // Offline: keep the previous offset; Convex reconnects on its own.
      }
    };
    void sync();
    const onVisible = () => document.visibilityState === "visible" && void sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [timeNow]);
}

/** Server-adjusted "now", re-rendered every `intervalMs`. */
export function useServerNow(intervalMs = 250): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** "m:ss" for a remaining duration. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
