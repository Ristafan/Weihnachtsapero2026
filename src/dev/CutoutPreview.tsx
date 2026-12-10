// DEV ONLY: runs the face cutout (FR-57a) on an image from /public and shows
// the result on the characters at the sizes used in the app.
// /__preview?s=cutout&img=/some-face.jpg

import { useEffect, useState } from "react";
import { faceCutout } from "../lib/faceCutout";
import { Animal } from "../ui/Animal";

export function CutoutPreview({ src }: { src: string }) {
  const [state, setState] = useState<{ url?: string; error?: string; ms?: number; bytes?: number }>({});

  useEffect(() => {
    const img = new Image();
    img.onload = async () => {
      const t0 = performance.now();
      try {
        const blob = await faceCutout(img);
        if (!blob) setState({ error: "Kein Gesicht gefunden" });
        else setState({ url: URL.createObjectURL(blob) + "#cutout", ms: Math.round(performance.now() - t0), bytes: blob.size });
      } catch (e) {
        setState({ error: String(e) });
      }
    };
    img.onerror = () => setState({ error: "Bild nicht ladbar" });
    img.src = src;
  }, [src]);

  return (
    <div className="min-h-dvh bg-pine-deep p-4 text-cream">
      <p id="status">{state.error ?? (state.url ? `fertig in ${state.ms} ms, ${Math.round((state.bytes ?? 0) / 1024)} KB` : "rechnet …")}</p>
      {state.url && (
        <div className="mt-3 flex flex-wrap items-end gap-6">
          <img
            src={state.url}
            alt=""
            width={160}
            height={160}
            style={{ background: "repeating-conic-gradient(#bbb 0 25%, #eee 0 50%) 0 0 / 16px 16px" }}
          />
          <Animal seed="p1" sweater="#2F6FDB" size={124} photoUrl={state.url} hat />
          <Animal seed="p1" sweater="#E58A1F" size={124} photoUrl={state.url} />
          <div className="flex h-24 w-24 items-end justify-center overflow-hidden rounded-2xl bg-pine">
            <Animal seed="p1" sweater="#D6409F" size={84} bust photoUrl={state.url} />
          </div>
          <div className="rounded-xl bg-pine-raised px-1 pb-2 pt-1">
            <Animal seed="p1" sweater="#2F6FDB" size={54} bust photoUrl={state.url} />
          </div>
          <span className="flex h-11 w-11 items-end justify-center overflow-hidden rounded-full bg-pine-light ring-2 ring-[#2F6FDB]">
            <Animal seed="p1" sweater="#2F6FDB" size={40} bust photoUrl={state.url} />
          </span>
          <Animal seed="p2" sweater="#2F6FDB" size={124} hat />
        </div>
      )}
    </div>
  );
}
