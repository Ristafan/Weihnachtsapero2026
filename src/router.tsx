import { createBrowserRouter } from "react-router";
import { AdminApp } from "./admin/AdminApp";
import { PrintCards } from "./admin/PrintCards";
import { CardEntry } from "./entry/CardEntry";
import { Home } from "./player/Home";

export const router = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/k/:token", element: <CardEntry /> },
  { path: "/admin", element: <AdminApp /> },
  { path: "/admin/print", element: <PrintCards /> },
  { path: "*", element: <Home /> },
]);
