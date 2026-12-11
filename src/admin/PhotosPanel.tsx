import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { familyLabel, reasonText } from "../lib/format";

const inputClass =
  "min-h-12 w-full rounded-xl border-2 border-cream/40 bg-pine-light px-3 text-lg text-cream outline-none focus:border-gold";

/** FR-60: upload link for the photos of the evening, and who wants them by email. */
export function PhotosPanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.wrapped.adminList, { adminToken });
  const setShareUrl = useMutation(api.wrapped.setShareUrl);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (data) setUrl(data.shareUrl ?? "");
  }, [data?.shareUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    const result = await setShareUrl({ adminToken, url });
    setMessage(result.ok ? (url.trim() ? "Link gespeichert." : "Link entfernt.") : reasonText(result.reason));
  }

  const rows = data?.rows ?? [];
  const emails = rows.flatMap((r) => (r.email ? [r.email] : []));

  async function copyEmails() {
    try {
      await navigator.clipboard.writeText(emails.join(", "));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage("Kopieren ging nicht. Markiere die Adressen in der Liste.");
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-cream/15 bg-pine-deep/70 p-4">
      <h2 className="text-xl font-bold">Fotos vom Abend</h2>
      <p className="text-base opacity-80">
        Am Ende fragt jedes Handy, ob die Person Fotos hochladen und alle Fotos morgen per E-Mail bekommen möchte. Am besten
        eignet sich ein Upload-Ordner in deinem kDrive bei Infomaniak (dort heisst er «Dropbox»): hochladen geht ohne Konto, und
        so stimmt es mit dem Datenschutzhinweis überein.
      </p>
      <label className="flex flex-col gap-2">
        <span className="font-bold">Link zum Hochladen</span>
        <input
          type="url"
          inputMode="url"
          placeholder="https://kdrive.infomaniak.com/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className={inputClass}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button onClick={save} className="min-h-12 rounded-xl bg-gold px-4 text-lg font-bold text-pine-deep">
          Link speichern
        </button>
        {data?.shareUrl && (
          <a href={data.shareUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center rounded-xl border-2 border-cream/40 px-4 text-lg font-bold">
            Link testen
          </a>
        )}
      </div>
      {!data?.shareUrl && <p className="text-base text-gold-soft">Ohne Link können die Gäste nur «Fotos erhalten» wählen.</p>}
      {message && (
        <p role="status" className="rounded-xl bg-cream px-4 py-2 text-base text-pine">
          {message}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg">
          {emails.length} {emails.length === 1 ? "E-Mail-Adresse" : "E-Mail-Adressen"} ·{" "}
          {rows.filter((r) => r.uploadOpened).length}× «Fotos hochladen» getippt · {rows.filter((r) => r.declined).length}× «Nein,
          danke»
        </p>
        {emails.length > 0 && (
          <button onClick={copyEmails} className="min-h-12 rounded-xl border-2 border-cream/40 px-4 text-base font-bold">
            {copied ? "Kopiert" : "Alle E-Mails kopieren"}
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="opacity-75">Noch keine Antworten.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead>
              <tr className="border-b border-cream/20">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Familie</th>
                <th className="py-2 pr-3">E-Mail</th>
                <th className="py-2">Hochladen</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.signupId} className="border-b border-cream/10">
                  <td className="py-2 pr-3 font-bold">{r.name}</td>
                  <td className="py-2 pr-3">{familyLabel(r.familyName)}</td>
                  <td className="select-all break-all py-2 pr-3">{r.email ?? (r.declined ? "– (Nein, danke)" : "–")}</td>
                  <td className="py-2">{r.uploadOpened ? "Link geöffnet" : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm opacity-70">«Link geöffnet» heisst: die Person hat auf «Fotos hochladen» getippt. Ob sie wirklich hochgeladen hat, siehst du in deinem kDrive.</p>
    </section>
  );
}
