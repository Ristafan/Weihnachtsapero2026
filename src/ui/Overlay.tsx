import { useEffect, useRef, type ReactNode } from "react";

/**
 * Full-screen layer above the tabs (FR-17). Moves focus inside on open and
 * keeps Tab within the layer, so screen readers and keyboards stay in it.
 */
export function Overlay({ children, label, tone = "pine" }: { children: ReactNode; label: string; tone?: "pine" | "cream" }) {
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

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className={`fixed inset-0 z-40 overflow-y-auto ${tone === "cream" ? "bg-cream text-pine" : "bg-pine text-cream"}`}
    >
      <div
        className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5"
        style={{
          paddingTop: "max(1.5rem, env(safe-area-inset-top))",
          paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        }}
      >
        {children}
      </div>
    </div>
  );
}
