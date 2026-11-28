import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";
import { RouterProvider } from "react-router";
import { router } from "./router";
import { ConnectionBar } from "./ui/ConnectionBar";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./index.css";

// Create the client at module scope, never inside a component
const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

// Card tokens are login keys: never send them to analytics.
function redactCardToken(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: event.url.replace(/\/k\/[^/?#]+/, "/k/[token]") };
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <RouterProvider router={router} />
      <ConnectionBar />
    </ConvexProvider>
    <Analytics beforeSend={redactCardToken} />
  </StrictMode>,
);
