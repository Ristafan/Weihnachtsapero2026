import { lazy, Suspense } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { AdminApp } from "./admin/AdminApp";
import { PrintCards } from "./admin/PrintCards";
import { CardEntry } from "./entry/CardEntry";
import { FeedbackPage } from "./feedback/FeedbackPage";
import { PrivacyPage } from "./privacy/PrivacyPage";
import { PlayerApp } from "./player/PlayerApp";
import { TvScreen } from "./tv/TvScreen";

// Dev-only screen previews with sample data; stripped from production builds.
const devRoutes: RouteObject[] = [];
if (import.meta.env.DEV) {
  const Preview = lazy(() => import("./dev/Preview").then((m) => ({ default: m.Preview })));
  const TvPreview = lazy(() => import("./dev/TvPreview").then((m) => ({ default: m.TvPreview })));
  devRoutes.push(
    {
      path: "/__preview",
      element: (
        <Suspense>
          <Preview />
        </Suspense>
      ),
    },
    {
      path: "/__preview/tv",
      element: (
        <Suspense>
          <TvPreview />
        </Suspense>
      ),
    },
  );
}

export const router = createBrowserRouter([
  { path: "/", element: <PlayerApp /> },
  { path: "/k/:token", element: <CardEntry /> },
  { path: "/tv", element: <TvScreen /> },
  { path: "/feedback", element: <FeedbackPage /> },
  { path: "/datenschutz", element: <PrivacyPage /> },
  { path: "/admin", element: <AdminApp /> },
  { path: "/admin/print", element: <PrintCards /> },
  ...devRoutes,
  { path: "*", element: <PlayerApp /> },
]);
