import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

export default function App() {
  const count = useQuery(api.smoke.get);
  const bump = useMutation(api.smoke.bump);
  return (
    <main className="min-h-dvh grid place-items-center bg-[#12372A] text-[#F6F1E4] p-6">
      <button
        onClick={() => bump()}
        className="w-full max-w-sm rounded-2xl bg-[#C9A227] px-6 py-6 text-2xl font-bold text-[#12372A]"
      >
        Päckli: {count ?? "…"}
      </button>
    </main>
  );
}