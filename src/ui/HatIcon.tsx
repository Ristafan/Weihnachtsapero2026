/** Santa hat, used next to the hat holder's name. */
export function HatIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 40" className={className} role="img" aria-label="Weihnachtsmütze">
      <path d="M6 30 C10 12 22 4 34 6 C40 7 42 14 40 20 L36 16 C34 24 34 28 36 30 Z" fill="#c8102e" />
      <rect x="3" y="28" width="36" height="9" rx="4.5" fill="#f6f1e4" />
      <circle cx="40" cy="20" r="5" fill="#f6f1e4" />
    </svg>
  );
}
