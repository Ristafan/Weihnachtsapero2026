import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    // FR-46: single admin password. Optional so a deploy without it still
    // succeeds; admin login refuses until it is set.
    ADMIN_PASSWORD: v.optional(v.string()),
    // Base URL used in card QR codes, e.g. "https://weihnachtsfamilien.ch".
    // Falls back to the browser origin on the print page when unset.
    PUBLIC_BASE_URL: v.optional(v.string()),
  },
});

export default app;
