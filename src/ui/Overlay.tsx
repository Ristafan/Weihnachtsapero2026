import { useEffect, useRef, type ReactNode } from "react";

function useFocusTrap() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelector<HTMLElement>("button, [href], input, textarea")?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusable = [...el.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input, textarea")];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener("keydown", trap);
    return () => el.removeEventListener("keydown", trap);
  }, []);
  return ref;
}

/**
 * Full-screen layer above the tabs (FR-17). Moves focus inside on open and
 * keeps Tab within the layer.
 */
export function Overlay({ children, label }: { children: ReactNode; label: string }) {
  const ref = useFocusTrap();
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className="bg-app fixed inset-0 z-40 overflow-y-auto text-cream">
      <div
        className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4"
        style={{
          paddingTop: "max(1.25rem, env(safe-area-inset-top))",
          paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Bottom sheet on a dimmed backdrop (confirmations, small forms). */
export function Sheet({ children, label }: { children: ReactNode; label: string }) {
  const ref = useFocusTrap();
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 flex flex-col justify-end bg-pine-deep/75">
      <div
        className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-t-3xl bg-cream px-5 pt-3 text-pine-deep shadow-2xl"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))", animation: "sheet-up 0.22s ease-out" }}
      >
        <div className="mx-auto h-1.5 w-12 rounded-full bg-pine/20" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
