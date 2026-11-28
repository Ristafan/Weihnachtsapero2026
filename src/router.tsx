import { createBrowserRouter } from "react-router";
import { AdminApp } from "./admin/AdminApp";
import { PrintCards } from "./admin/PrintCards";
import { CardEntry } from "./entry/CardEntry";
import { PlayerApp } from "./player/PlayerApp";

export const router = createBrowserRouter([
  { path: "/", element: <PlayerApp /> },
  { path: "/k/:token", element: <CardEntry /> },
  { path: "/admin", element: <AdminApp /> },
  { path: "/admin/print", element: <PrintCards /> },
  { path: "*", element: <PlayerApp /> },
]);
