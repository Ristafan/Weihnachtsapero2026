import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-gold text-pine-deep shadow-[0_2px_0_0_#8f7215] active:translate-y-px active:shadow-none",
  secondary: "bg-cream text-pine-deep shadow-[0_2px_0_0_#b9b2a0] active:translate-y-px active:shadow-none",
  ghost: "bg-transparent text-cream ring-1 ring-inset ring-cream/30 active:bg-cream/10",
  danger: "bg-transparent text-cream ring-1 ring-inset ring-cream/30 active:bg-paeckli-red/30",
};

/** Full-width, ≥ 56 px tall, always labelled with text (no icon-only buttons). */
export function Button({
  variant = "primary",
  pending = false,
  className = "",
  disabled,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; pending?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending}
      className={`font-display min-h-14 w-full rounded-xl px-5 py-3 text-xl font-bold tracking-tight transition disabled:opacity-45 ${VARIANTS[variant]} ${className}`}
    >
      {pending ? "Einen Moment …" : children}
    </button>
  );
}
