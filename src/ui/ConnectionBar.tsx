import { useConvex } from "convex/react";
import { useEffect, useState } from "react";

const SHOW_AFTER_MS = 3_000;

/**
 * §10.4: a small "Verbindung wird hergestellt …" bar when the Convex client has
 * been disconnected for more than 3 s (avoids flicker). Convex reconnects and
 * resyncs on its own; queued mutations are sent after reconnecting.
 */
export function ConnectionBar() {
  const convex = useConvex();
  // Start of the current disconnect (null while connected) …
  const [disconnectedSince, setDisconnectedSince] = useState<number | null>(null);
  // … and the disconnect for which the 3 s timer has fired.
  const [shownFor, setShownFor] = useState<number | null>(null);

  useEffect(() => {
    const update = (connected: boolean) => setDisconnectedSince((prev) => (connected ? null : (prev ?? Date.now())));
    update(convex.connectionState().isWebSocketConnected);
    return convex.subscribeToConnectionState((state) => update(state.isWebSocketConnected));
  }, [convex]);

  useEffect(() => {
    if (disconnectedSince === null) return;
    const id = setTimeout(() => setShownFor(disconnectedSince), Math.max(0, disconnectedSince + SHOW_AFTER_MS - Date.now()));
    return () => clearTimeout(id);
  }, [disconnectedSince]);

  if (disconnectedSince === null || shownFor !== disconnectedSince) return null;
  if (import.meta.env.DEV && window.location.pathname.startsWith("/__preview")) return null; // previews have no backend
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[60] bg-cream px-4 py-2 text-center text-lg font-bold text-pine shadow print:hidden"
      style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
    >
      Verbindung wird hergestellt …
    </div>
  );
}
