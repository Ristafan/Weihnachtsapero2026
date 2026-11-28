import { useQuery } from "convex/react";
import { useCallback, useState } from "react";
import { api } from "../../convex/_generated/api";
import { getAdminToken, setAdminToken } from "../lib/session";

/** Admin token from localStorage, validated against the server. */
export function useAdmin() {
  const [token, setToken] = useState(getAdminToken);
  const check = useQuery(api.admin.whoami, token ? { adminToken: token } : "skip");

  const save = useCallback((next: string | undefined) => {
    setAdminToken(next);
    setToken(next);
  }, []);

  const status: "loading" | "in" | "out" = !token ? "out" : check === undefined ? "loading" : check.ok ? "in" : "out";
  return { token: status === "in" ? token! : undefined, status, save };
}
