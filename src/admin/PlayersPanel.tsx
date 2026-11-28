import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AGE_GROUPS, cardUrl, familyColor, familyLabel } from "../lib/format";
import { useRun } from "../lib/useRun";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { QrCode } from "../ui/QrCode";
import { inputClass, panelClass, smallButton, smallPrimary } from "./styles";

type Data = FunctionReturnType<typeof api.admin.players>;
type Row = Data["players"][number];
type Families = FunctionReturnType<typeof api.admin.families>["families"];

const ageLabel = (g: string) => AGE_GROUPS.find((a) => a.value === g)?.label ?? g;
const OPEN_LABEL: Record<string, string> = { PENDING: "Anfrage offen", ACTIVE: "spielt gerade" };

/** FR-48: players with name, family, age group, points, status, open encounter, and actions. */
export function PlayersPanel({ adminToken }: { adminToken: string }) {
  const data = useQuery(api.admin.players, { adminToken });
  const families = useQuery(api.admin.families, { adminToken });
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  if (!data || !families) return null;
  const shown = data.players.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <section className={panelClass}>
      <h2 className="text-2xl font-bold">Spieler ({data.players.length})</h2>
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Suchen" className={inputClass} />
      <ul className="flex flex-col gap-2">
        {shown.map((p) => (
          <li key={p.playerId} className={`rounded-xl bg-pine ${p.status === "gone" ? "opacity-60" : ""}`}>
            <button
              onClick={() => setOpenId(openId === p.playerId ? null : p.playerId)}
              aria-expanded={openId === p.playerId}
              className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left"
            >
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: familyColor(p.colorKey).hex }} />
              <span className="font-bold">{p.name}</span>
              <span className="text-base opacity-80">
                {familyLabel(p.familyName)} · {ageLabel(p.ageGroup)} · {p.points} P.
                {p.status === "gone" && " · gegangen"}
                {p.open && ` · ${OPEN_LABEL[p.open.state] ?? p.open.state} mit ${p.open.otherName}`}
              </span>
            </button>
            {openId === p.playerId && (
              <PlayerActions adminToken={adminToken} player={p} families={families.families} baseUrl={data.baseUrl} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlayerActions(props: { adminToken: string; player: Row; families: Families; baseUrl: string | null }) {
  const { adminToken, player } = props;
  const renamePlayer = useMutation(api.admin.renamePlayer);
  const movePlayer = useMutation(api.admin.movePlayer);
  const setStatus = useMutation(api.admin.setPlayerStatus);
  const deletePlayer = useMutation(api.admin.deletePlayer);
  const correctPoints = useMutation(api.admin.correctPoints);
  const { run, pending, error } = useRun();
  const [name, setName] = useState(player.name);
  const [familyId, setFamilyId] = useState<string>(player.familyId);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [confirm, setConfirm] = useState<"gone" | "delete" | null>(null);
  const args = { adminToken, playerId: player.playerId };
  const deltaValid = /^-?\d+$/.test(delta.trim()) && Number(delta) !== 0;

  return (
    <div className="flex flex-col gap-3 border-t border-cream/20 p-3">
      {error && <p role="alert">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} className={`${inputClass} flex-1`} />
        <button
          className={smallButton}
          disabled={pending || name.trim() === player.name}
          onClick={() => run(() => renamePlayer({ ...args, name }))}
        >
          Umbenennen
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={familyId} onChange={(e) => setFamilyId(e.target.value)} className={`${inputClass} flex-1`}>
          {props.families.map((f) => (
            <option key={f.familyId} value={f.familyId}>
              {familyLabel(f.name)}
            </option>
          ))}
        </select>
        <button
          className={smallButton}
          disabled={pending || familyId === player.familyId}
          onClick={() => run(() => movePlayer({ ...args, familyId: familyId as Id<"families"> }))}
        >
          Familie wechseln
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
          inputMode="numeric"
          placeholder="± Punkte"
          className={`${inputClass} w-28`}
        />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Grund" className={`${inputClass} flex-1`} />
        <button
          className={smallButton}
          disabled={pending || !deltaValid || !note.trim()}
          onClick={async () => {
            const result = await run(() => correctPoints({ adminToken, playerId: player.playerId, playerDelta: Number(delta), note }));
            if (result?.ok) {
              setDelta("");
              setNote("");
            }
          }}
        >
          Punkte korrigieren
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button className={smallButton} onClick={() => setShowQr((s) => !s)}>
          {showQr ? "QR ausblenden" : "Login-QR zeigen"}
        </button>
        {player.status === "active" ? (
          <button className={smallButton} disabled={pending} onClick={() => setConfirm("gone")}>
            Als gegangen markieren
          </button>
        ) : (
          <button className={smallPrimary} disabled={pending} onClick={() => run(() => setStatus({ ...args, status: "active" }))}>
            Reaktivieren
          </button>
        )}
        <button className={smallButton} disabled={pending} onClick={() => setConfirm("delete")}>
          Löschen
        </button>
      </div>

      {showQr && (
        <div className="flex flex-col gap-2">
          <div className="max-w-64 rounded-2xl bg-white p-4">
            <QrCode value={cardUrl(props.baseUrl, player.cardToken)} className="aspect-square w-full" />
          </div>
          <p className="break-all text-base">{cardUrl(props.baseUrl, player.cardToken)}</p>
        </div>
      )}

      {confirm === "gone" && (
        <ConfirmDialog
          title={`${player.name} als gegangen markieren?`}
          confirmLabel="Ja, als gegangen markieren"
          pending={pending}
          onConfirm={async () => {
            await run(() => setStatus({ ...args, status: "gone" }));
            setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        >
          <p className="text-xl">Eine laufende Herausforderung wird beendet. Die Punkte bleiben.</p>
        </ConfirmDialog>
      )}
      {confirm === "delete" && (
        <ConfirmDialog
          title={`${player.name} löschen?`}
          confirmLabel="Ja, löschen"
          pending={pending}
          onConfirm={async () => {
            await run(() => deletePlayer(args));
            setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        >
          <p className="text-xl">
            Die Person verschwindet überall, ihre Karte funktioniert nicht mehr. Bisherige Punkte bleiben im Punktebuch, bis du sie
            korrigierst.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
