// Shared Tailwind classes for the admin board: plain and practical on purpose.

export const inputClass =
  "min-h-11 rounded-md border border-cream/30 bg-pine-deep px-3 text-base text-cream outline-none focus:border-gold";

export const panelClass = "flex flex-col gap-3 rounded-lg border border-cream/15 bg-pine-deep/70 p-4";

export const smallButton =
  "min-h-11 rounded-md border border-cream/35 px-3 text-sm font-bold hover:bg-cream/10 disabled:opacity-40";

export const smallPrimary = "min-h-11 rounded-md bg-gold px-3 text-sm font-bold text-pine-deep disabled:opacity-40";

/** "14:05" in local time. */
export const clockTime = (ms: number) =>
  new Date(ms).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
