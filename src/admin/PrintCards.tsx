import { useQuery } from "convex/react";
import { Link, useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { cardUrl } from "../lib/format";
import { QrCode } from "../ui/QrCode";
import { useAdmin } from "./useAdmin";
import "./print.css";

const CARDS_PER_SHEET = 8;

/** `/admin/print?batch=N` — print to PDF from Chrome, scale 100 %, no margins. */
export function PrintCards() {
  const admin = useAdmin();
  const [params] = useSearchParams();
  const batchParam = params.get("batch");
  const batch = batchParam !== null && /^\d+$/.test(batchParam) ? Number(batchParam) : undefined;
  const data = useQuery(api.cards.listForPrint, admin.token ? { adminToken: admin.token, batch } : "skip");

  if (admin.status === "out") {
    return (
      <div className="p-6">
        Bitte zuerst im <Link to="/admin" className="underline">Admin</Link> anmelden.
      </div>
    );
  }
  if (!data) return <div className="p-6">Wird geladen …</div>;

  const sheets: (typeof data.cards)[] = [];
  for (let i = 0; i < data.cards.length; i += CARDS_PER_SHEET) {
    sheets.push(data.cards.slice(i, i + CARDS_PER_SHEET));
  }
  const base = data.baseUrl ?? window.location.origin;

  return (
    <div className="print-root">
      <div className="print-toolbar mx-auto flex max-w-[210mm] flex-col gap-3 px-4 pt-4 text-pine">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin" className="flex min-h-12 items-center rounded-xl bg-pine px-4 font-bold text-cream">
            Zurück
          </Link>
          <button
            onClick={() => window.print()}
            className="min-h-12 rounded-xl bg-gold px-4 font-bold text-pine"
          >
            Drucken
          </button>
          <span>
            Stapel {data.batch ?? "–"}: {data.cards.length} Karten auf {sheets.length} Seiten
          </span>
        </div>
        <p className="text-base">
          QR-Codes zeigen auf <strong>{base}/k/…</strong>
          {!data.baseUrl && " (PUBLIC_BASE_URL ist nicht gesetzt, vor dem Druck setzen!)"}
        </p>
        {data.cards.some((c) => c.claimed) && (
          <p className="text-base">Achtung: Einige Karten in diesem Stapel sind schon vergeben.</p>
        )}
      </div>

      {sheets.map((cards, i) => (
        <div className="print-sheet" key={i}>
          {cards.map((card) => (
            <div className="print-card" key={card.token}>
              <QrCode value={cardUrl(data.baseUrl, card.token)} className="print-qr" />
              <div className="print-text">
                <Ornament />
                <div className="print-title">
                  <span className="print-title-small">Die</span>
                  Weihnachts&shy;familien
                </div>
                <div className="print-subtitle">Scannen und mitspielen</div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Small Christmas bauble. */
function Ornament() {
  return (
    <svg className="print-ornament" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="16" y="3" width="8" height="6" rx="1.5" fill="#c9a227" />
      <circle cx="20" cy="24" r="14" fill="#12372a" />
      <path d="M7 21 Q20 27 33 21" stroke="#c9a227" strokeWidth="2.2" fill="none" />
      <path d="M8 28 Q20 34 32 28" stroke="#c9a227" strokeWidth="1.4" fill="none" />
      <circle cx="15" cy="18" r="2.5" fill="#f6f1e4" opacity="0.7" />
    </svg>
  );
}
