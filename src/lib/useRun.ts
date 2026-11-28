import { useCallback, useState } from "react";
import { reasonText } from "./format";

type Result = { ok: true } | { ok: false; reason: string };

/**
 * Runs a mutation with a pending flag (buttons disable while it runs) and a
 * German error message for `{ ok: false, reason }`. The server still decides.
 */
export function useRun() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async <R extends Result | null>(fn: () => Promise<R>): Promise<R | null> => {
    setPending(true);
    setError(null);
    try {
      const result = await fn();
      if (!result) setError(reasonText("unknown"));
      else if (!result.ok) setError(reasonText(result.reason));
      return result;
    } catch {
      setError(reasonText("unknown"));
      return null;
    } finally {
      setPending(false);
    }
  }, []);

  return { run, pending, error, clearError: () => setError(null) };
}
