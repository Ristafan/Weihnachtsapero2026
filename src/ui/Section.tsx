import type { ReactNode } from "react";

/** A card section with a small uppercase label and an optional action on the right. */
export function Section({
  label,
  action,
  children,
  className = "",
  flush = false,
}: {
  label?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** No inner padding (for edge-to-edge content like the family photo). */
  flush?: boolean;
}) {
  return (
    <section className={`card ${flush ? "overflow-hidden" : "p-4"} ${className}`}>
      {(label || action) && (
        <header className={`flex items-center justify-between gap-3 ${flush ? "px-4 pt-4" : "mb-3"}`}>
          {label && <h2 className="eyebrow">{label}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Error / info notice in the cream style. */
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-lg font-semibold ${tone === "error" ? "bg-cream text-paeckli-red" : "bg-cream text-pine-deep"}`}
    >
      {children}
    </p>
  );
}
