import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-gold text-pine",
  secondary: "bg-cream text-pine",
  ghost: "bg-transparent text-cream border-2 border-cream/40",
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
      className={`min-h-14 w-full rounded-2xl px-5 py-3 text-xl font-bold transition-opacity disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {pending ? "Einen Moment …" : children}
    </button>
  );
}
