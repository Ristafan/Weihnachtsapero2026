// Shared Tailwind classes for the admin board (functional styling; the UI
// overhaul will replace these).

export const inputClass =
  "min-h-12 rounded-xl border-2 border-cream/40 bg-pine px-3 text-lg text-cream outline-none focus:border-gold";

export const panelClass = "flex flex-col gap-3 rounded-3xl bg-pine-light p-5";

export const smallButton =
  "min-h-12 rounded-xl border-2 border-cream/40 px-3 text-base font-bold disabled:opacity-40";

export const smallPrimary = "min-h-12 rounded-xl bg-gold px-3 text-base font-bold text-pine disabled:opacity-40";

/** "14:05" in local time. */
export const clockTime = (ms: number) =>
  new Date(ms).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
