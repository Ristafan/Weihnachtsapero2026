import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { familyColor, familyLabel } from "../../lib/format";
import { useRun } from "../../lib/useRun";
import { Animal } from "../../ui/Animal";
import { Button } from "../../ui/Button";
import { Brand, Screen, Title } from "../../ui/Screen";
import { Notice, Section } from "../../ui/Section";
import { drawCollage, type Tile } from "./collage";

export type Wrapped = NonNullable<FunctionReturnType<typeof api.wrapped.mine>>;
type Stats = Wrapped["stats"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A playful title from the stats (gender-neutral). */
export function titleFor(s: Stats): { title: string; subtitle: string } {
  if (s.played === 0) return { title: "Gemütliche Seele", subtitle: "Heute zählte vor allem das Apéro." };
  if (s.place === 1) return { title: "Weihnachtsstern", subtitle: "Ganz oben in der Rangliste." };
  if (s.duelsWon >= 3 && s.duelsWon >= s.greenDone) return { title: "Duell-Ass", subtitle: `${s.duelsWon} Duelle gewonnen.` };
  if (s.family && s.familiesMet >= s.family.familyCount - 1 && s.played >= 4)
    return { title: "Kontaktwunder", subtitle: "Mit allen anderen Familien gespielt." };
  if (s.greenDone >= 4) return { title: "Teamgeist", subtitle: `${s.greenDone} Challenges gemeinsam geschafft.` };
  if (s.duelsLost >= 2 && s.duelsWon === 0) return { title: "Tapferes Herz", subtitle: "Jedes Duell mit Mut angenommen." };
  if (s.started > s.challenged) return { title: "Herausforderungs-Profi", subtitle: `${s.started}-mal selbst herausgefordert.` };
  return { title: "Allround-Talent", subtitle: "Ein bisschen von allem." };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function tilesFor(s: Stats): Tile[] {
  const tiles: Tile[] = [
    { value: String(s.points), label: s.points === 1 ? "Punkt" : "Punkte" },
    ...(s.place ? [{ value: `${s.place}. Platz`, label: `von ${s.playerCount}` }] : []),
    { value: String(s.played), label: "Begegnungen" },
    { value: String(s.greenDone), label: s.greenDone === 1 ? "Challenge geschafft" : "Challenges geschafft" },
    { value: `${s.duelsWon}:${s.duelsLost}`, label: "Duelle gewonnen : verloren" },
    { value: String(s.familiesMet), label: s.familiesMet === 1 ? "Familie getroffen" : "Familien getroffen" },
  ];
  return tiles;
}

function linesFor(s: Stats): string[] {
  const lines: string[] = [];
  if (s.topOpponent) lines.push(`Am meisten gespielt mit ${s.topOpponent.name} (${s.topOpponent.count}-mal)`);
  if (s.topTopic) lines.push(`Lieblingsthema: ${s.topTopic.topic}`);
  if (s.family) lines.push(`${familyLabel(s.family.name)}: ${s.family.place}. von ${s.family.familyCount} Familien`);
  return lines;
}

/** FR-59/60: photos question first, then the personal "Rückblick" with share image. */
export function FinalScreen(props: {
  sessionToken: string;
  playerId: string;
  photoUrl: string | null;
  wrapped: Wrapped;
  onBack: () => void;
}) {
  const [askPhotos, setAskPhotos] = useState(false);
  const answered = props.wrapped.photos.answer !== null;
  if (!answered || askPhotos) {
    return <PhotoQuestion sessionToken={props.sessionToken} wrapped={props.wrapped} onDone={() => setAskPhotos(false)} />;
  }
  return <Review {...props} onPhotos={() => setAskPhotos(true)} />;
}

function PhotoQuestion({ sessionToken, wrapped, onDone }: { sessionToken: string; wrapped: Wrapped; onDone: () => void }) {
  const save = useMutation(api.wrapped.savePhotoChoice);
  const { run, pending, error } = useRun();
  const [email, setEmail] = useState(wrapped.photos.answer?.email ?? "");
  const valid = EMAIL.test(email.trim());
  const shareUrl = wrapped.photos.shareUrl;

  const choose = (choice: "upload" | "receive" | "decline") =>
    run(async () => {
      const result = await save({ sessionToken, choice, email: choice === "decline" ? undefined : email.trim() });
      if (result.ok) onDone();
      return result;
    });

  return (
    <Screen>
      <Brand />
      <Title>Fotos vom Abend</Title>
      <p className="text-xl leading-snug">
        {shareUrl
          ? "Möchtest du die Fotos des Abends? Mit «Fotos hochladen» bekommst du einen Link zum Hochladen deiner eigenen Fotos und morgen alle Fotos per E-Mail. Mit «Nur Fotos erhalten» bekommst du nur die Fotos."
          : "Möchtest du die Fotos des Abends? Mit «Fotos erhalten» bekommst du sie morgen per E-Mail."}
      </p>
      <label className="flex flex-col gap-2">
        <span className="eyebrow">Deine E-Mail-Adresse</span>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={254}
          className="min-h-14 rounded-xl border-2 border-cream/25 bg-pine-light px-4 text-xl text-cream outline-none focus:border-gold"
        />
      </label>
      <p className="text-base opacity-75">
        Deine E-Mail-Adresse sehe nur ich.{" "}
        <a href="/datenschutz" target="_blank" rel="noopener noreferrer" className="underline">
          Datenschutzhinweis
        </a>
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="mt-auto flex flex-col gap-3">
        {shareUrl && (
          <p className="text-base leading-snug opacity-80">
            Bitte lade nur Fotos hoch, mit denen die abgebildeten Personen einverstanden sind. Alle, die Fotos erhalten möchten,
            sehen die hochgeladenen Fotos.
          </p>
        )}
        {shareUrl && (
          // A real link, so the upload page opens even where pop-ups are blocked.
          <a
            href={valid ? shareUrl : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!valid || pending}
            onClick={(e) => {
              if (!valid || pending) {
                e.preventDefault();
                return;
              }
              void choose("upload");
            }}
            className={`font-display flex min-h-14 w-full items-center justify-center rounded-xl bg-gold px-5 py-3 text-xl font-bold tracking-tight text-pine-deep ${
              valid ? "" : "opacity-45"
            }`}
          >
            Fotos hochladen
          </a>
        )}
        <Button variant={shareUrl ? "secondary" : "primary"} disabled={!valid} pending={pending} onClick={() => choose("receive")}>
          {shareUrl ? "Nur Fotos erhalten" : "Fotos erhalten"}
        </Button>
        {!valid && <p className="-mt-1 text-center text-sm opacity-75">Gib zuerst deine E-Mail-Adresse ein.</p>}
        <Button variant="ghost" disabled={pending} onClick={() => choose("decline")}>
          Nein, danke
        </Button>
      </div>
    </Screen>
  );
}

function Review(props: {
  sessionToken: string;
  playerId: string;
  photoUrl: string | null;
  wrapped: Wrapped;
  onBack: () => void;
  onPhotos: () => void;
}) {
  const { wrapped } = props;
  const s = wrapped.stats;
  const color = familyColor(s.family?.colorKey ?? "blau");
  const { title, subtitle } = titleFor(s);
  const tiles = tilesFor(s);
  const lines = linesFor(s);
  const avatarRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  // Prepared in advance, so "Teilen" can open the share sheet right away
  // (browsers only allow it directly after a tap).
  const key = JSON.stringify([s, props.photoUrl, wrapped.name]);
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    drawCollage({
      name: wrapped.name,
      familyName: s.family ? familyLabel(s.family.name) : "",
      familyHex: color.hex,
      title,
      subtitle,
      tiles,
      lines,
      avatar: avatarRef.current?.querySelector("svg") ?? null,
      avatarFallback: fallbackRef.current?.querySelector("svg") ?? null,
    })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], "weihnachtsfamilien-rueckblick.png", { type: "image/png" }), url });
      })
      .catch(() => !cancelled && setImageError(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const canShareFile = image !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [image.file] });

  async function share() {
    if (!image) return;
    setShareError(null);
    try {
      await navigator.share({
        files: [image.file],
        title: "Mein Weihnachtsfamilien-Rückblick",
        text: `Mein Rückblick auf die Weihnachtsfamilien 2026: ${title}!`,
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setShareError("Teilen hat nicht geklappt. Speichere das Bild und teile es von dort.");
    }
  }

  const answer = wrapped.photos.answer;
  const savePhotoChoice = useMutation(api.wrapped.savePhotoChoice);

  return (
    <Screen>
      <Brand />
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="eyebrow">Dein Rückblick</p>
        <div ref={avatarRef}>
          <Animal seed={props.playerId} sweater={color.hex} size={150} photoUrl={props.photoUrl} age={wrapped.ageGroup} hat={s.place === 1} />
        </div>
        {/* Same character without photo: used for the image if the photo can't be loaded. */}
        <div ref={fallbackRef} hidden>
          <Animal seed={props.playerId} sweater={color.hex} size={150} age={wrapped.ageGroup} hat={s.place === 1} />
        </div>
        <h1 className="font-display text-[2.2rem] font-extrabold leading-none tracking-tight">{wrapped.name}</h1>
        {s.family && (
          <span className="rounded-full px-4 py-1 text-lg font-bold text-white" style={{ backgroundColor: color.hex }}>
            {familyLabel(s.family.name)}
          </span>
        )}
        <p className="font-display mt-2 text-[2rem] font-extrabold leading-tight text-gold">{title}</p>
        <p className="text-lg opacity-85">{subtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="card flex flex-col items-center justify-center p-3 text-center">
            <span className="font-display tabular text-[2rem] font-extrabold leading-none text-gold-soft">{t.value}</span>
            <span className="mt-1 text-base leading-tight opacity-85">{t.label}</span>
          </div>
        ))}
      </div>

      <Section label="Noch mehr">
        <ul className="flex flex-col gap-2 text-lg">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
          <li>
            {s.started}-mal selbst herausgefordert, {s.challenged}-mal herausgefordert worden.
          </li>
          <li>{plural(s.opponents, "verschiedene Person", "verschiedene Personen")} getroffen.</li>
          {s.answers.map((a) => (
            <li key={a}>Eure Antwort: «{a}»</li>
          ))}
        </ul>
      </Section>

      <Section label="Teilen">
        {image ? (
          <img src={image.url} alt="Dein Rückblick als Bild" className="mx-auto mb-3 w-1/2 rounded-xl shadow-lg" />
        ) : (
          <p className="mb-3 text-lg">{imageError ? "Das Bild konnte nicht erstellt werden." : "Dein Bild wird erstellt …"}</p>
        )}
        <div className="flex flex-col gap-3">
          {canShareFile && <Button onClick={share}>Rückblick teilen</Button>}
          {image && (
            <a
              href={image.url}
              download="weihnachtsfamilien-rueckblick.png"
              className={`font-display flex min-h-14 w-full items-center justify-center rounded-xl px-5 py-3 text-xl font-bold tracking-tight ${
                canShareFile ? "ring-1 ring-inset ring-cream/30" : "bg-gold text-pine-deep"
              }`}
            >
              Bild speichern
            </a>
          )}
          {shareError && <Notice tone="error">{shareError}</Notice>}
          <p className="text-base opacity-75">Zum Beispiel per WhatsApp, E-Mail oder in deiner Story.</p>
        </div>
      </Section>

      <Section label="Fotos vom Abend">
        {answer?.email ? (
          <p className="mb-3 text-lg">
            Du bekommst die Fotos morgen an <strong className="break-all">{answer.email}</strong>.
          </p>
        ) : (
          <p className="mb-3 text-lg">Möchtest du doch Fotos hochladen oder alle Fotos per E-Mail bekommen?</p>
        )}
        <div className="flex flex-col gap-3">
          {answer?.email && wrapped.photos.shareUrl ? (
            <>
            <p className="text-base leading-snug opacity-80">
            Bitte lade nur Fotos hoch, mit denen die abgebildeten Personen einverstanden sind. Alle, die Fotos erhalten möchten,
            sehen die hochgeladenen Fotos.
          </p>
            <a
              href={wrapped.photos.shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void savePhotoChoice({ sessionToken: props.sessionToken, choice: "upload", email: answer.email! })}
              className="font-display flex min-h-14 w-full items-center justify-center rounded-xl bg-cream px-5 py-3 text-xl font-bold tracking-tight text-pine-deep"
            >
              Fotos hochladen
            </a>
            </>
          ) : null}
          <Button variant="ghost" onClick={props.onPhotos}>
            {answer?.email ? "E-Mail-Adresse ändern" : wrapped.photos.shareUrl ? "Fotos hochladen oder erhalten" : "Fotos erhalten"}
          </Button>
        </div>
      </Section>

      <a
        href="/feedback"
        className="font-display flex min-h-14 w-full items-center justify-center rounded-xl bg-cream px-5 py-3 text-xl font-bold tracking-tight text-pine-deep"
      >
        Feedback zum Abend geben
      </a>
      <Button variant="ghost" onClick={props.onBack}>
        Zum Familien-Chat
      </Button>
    </Screen>
  );
}
