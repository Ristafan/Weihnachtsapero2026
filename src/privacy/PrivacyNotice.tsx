import type { ReactNode } from "react";

// Datenschutzhinweis, text by the organizer (11 Dec 2026). Keep it in step with
// what the app really does; change the "Stand" date with every change.

function H({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 text-xl font-extrabold tracking-tight">{children}</h3>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">{children}</ul>;
}

const MAIL = "martin.faehnrich@gmail.com";

/** The full privacy notice; shared by the registration and `/datenschutz`. */
export function PrivacyNotice() {
  return (
    <div className="text-lg leading-snug">
      <h2 className="text-2xl font-extrabold tracking-tight">Datenschutzhinweis – Die Weihnachtsfamilien</h2>
      <p className="mt-1 text-base opacity-75">Stand: 11. Dezember 2026</p>
      <p className="mt-3">
        Diese App ist ein Spiel für den privaten Weihnachtsapéro vom 12. Dezember 2026. Hier erfährst du, welche Daten von dir
        bearbeitet werden und was damit passiert.
      </p>

      <H>Wer ist verantwortlich?</H>
      <p className="mt-2">
        Martin Fähnrich, Oberengstringen,{" "}
        <a href={`mailto:${MAIL}`} className="underline">
          {MAIL}
        </a>
      </p>

      <H>Welche Daten werden erfasst?</H>
      <List>
        <li>
          <strong>Vorname</strong> (oder Spitzname) und <strong>Altersgruppe</strong>: für die Familienzuteilung und damit dich
          andere herausfordern können.
        </li>
        <li>
          <strong>Profilfoto</strong>: ein Foto von dir, das in der App neben deinem Namen, auf dem TV und in deinem Rückblick
          erscheint. Das Profilfoto ist freiwillig.
        </li>
        <li>
          <strong>Spieldaten</strong>: Familie, Punkte, gespielte Herausforderungen und Antworten, die ihr in der App eintippt.
        </li>
        <li>
          <strong>E-Mail-Adresse</strong> (freiwillig): nur wenn du am Schluss Fotos des Abends hochladen oder erhalten möchtest.
        </li>
        <li>
          <strong>Login über deine Karte</strong>: Dein Handy speichert einen Schlüssel, damit du angemeldet bleibst. Es gibt kein
          Passwort.
        </li>
        <li>
          <strong>Nutzungsstatistik</strong>: Vercel Web Analytics erfasst anonyme Seitenaufrufe (z. B. aufgerufene Seite,
          Gerätetyp). Es werden keine Cookies gesetzt und keine Profile über verschiedene Websites erstellt.
        </li>
      </List>

      <H>Wofür werden die Daten verwendet?</H>
      <List>
        <li>Für das Spiel am Apéro.</li>
        <li>
          Deine E-Mail-Adresse nur, um dir den Upload-Link und die Fotos des Abends zu schicken. Keine Newsletter, keine weiteren
          E-Mails.
        </li>
        <li>Als persönliche Erinnerung an den Abend (siehe unten).</li>
      </List>
      <p className="mt-2">Es gibt keine Werbung, keinen Verkauf und keine Weitergabe an Dritte zu eigenen Zwecken.</p>

      <H>Wer sieht deine Daten?</H>
      <List>
        <li>
          <strong>Mitspielende</strong> sehen deinen Namen, dein Profilfoto und deine Familie. Deine Punkte sehen sie auf ihren
          Handys nicht.
        </li>
        <li>
          <strong>Auf dem TV</strong> erscheinen Namen, Profilfotos und Antworten auf Aufgaben. Während des Spiels zeigt er eine
          Rangliste ohne Punkte. Punkte erscheinen erst im Finale.
        </li>
        <li>
          <strong>Deine E-Mail-Adresse</strong> sehe nur ich als Spielleitung. Die Fotos verschicke ich so, dass die Empfänger die
          anderen Adressen nicht sehen (Bcc).
        </li>
        <li>
          <strong>Dein Rückblick</strong> wird auf deinem Handy erstellt. Ob du das Bild speicherst oder teilst, entscheidest du.
        </li>
      </List>

      <H>Fotos des Abends (kDrive)</H>
      <p className="mt-2">
        Wer möchte, kann nach dem Spiel eigene Fotos des Abends über einen Link in meinen <strong>kDrive bei Infomaniak</strong>{" "}
        hochladen. Alle, die «Fotos hochladen» oder «Nur Fotos erhalten» gewählt haben, bekommen danach per E-Mail einen Link zu
        diesen Fotos.
      </p>
      <List>
        <li>
          Alle Empfänger können <strong>alle</strong> hochgeladenen Fotos ansehen und herunterladen. Was jemand heruntergeladen
          hat, kann ich nicht mehr zurückholen.
        </li>
        <li>Bitte lade nur Fotos hoch, mit denen die abgebildeten Personen einverstanden sind.</li>
        <li>Bist du auf einem Foto, das du nicht in der Sammlung haben willst, sag es mir. Ich entferne es.</li>
      </List>

      <H>Wo werden die Daten gespeichert?</H>
      <List>
        <li>
          <strong>Vercel Inc.</strong> (USA): Hosting der Website und anonyme Statistik.
        </li>
        <li>
          <strong>Convex, Inc.</strong> (USA): Datenbank mit Namen, Altersgruppen, Spieldaten, E-Mail-Adressen und Profilfotos.
          Die Server stehen in Irland (EU).
        </li>
        <li>
          <strong>Infomaniak Network AG</strong> (Schweiz): kDrive mit den Fotos des Abends. Die Daten liegen ausschliesslich in
          Rechenzentren in der Schweiz.
        </li>
        <li>
          <strong>Sicherungskopien</strong>: Während des Spiels speichere ich regelmässig eine Sicherungskopie der Spieldaten auf
          meinem eigenen Gerät, damit bei einer Panne nichts verloren geht.
        </li>
        <li>
          <strong>E-Mail-Versand</strong>: über mein E-Mail-Konto bei Google (Gmail).
        </li>
      </List>
      <p className="mt-2">
        Vercel, Convex und Google sind Unternehmen aus den USA. Die USA haben nicht in jedem Fall ein mit der Schweiz
        vergleichbares Datenschutzniveau. Vercel verpflichtet sich vertraglich zum Datenschutz.
      </p>

      <H>Wie lange werden die Daten gespeichert?</H>
      <List>
        <li>
          <strong>Bei Vercel und Convex</strong> werden alle Daten spätestens am 31. Dezember 2026 gelöscht.
        </li>
        <li>
          <strong>E-Mail-Adressen</strong> lösche ich auf Anfrage.
        </li>
        <li>
          <strong>Fotos auf kDrive</strong> bleiben bis zum 31. Dezember 2026 verfügbar. Danach schalte ich den Link ab.
        </li>
        <li>
          <strong>Private Kopie:</strong> Vorher speichere ich eine Kopie (Namen, Altersgruppen, Fotos und Spielergebnisse) privat
          als Erinnerung an den Abend. Die Sicherungskopien vom Abend lösche ich, sobald diese Kopie erstellt ist. Die private
          Kopie gebe ich bei Anfrage an die Gastgeber weiter, aber veröffentliche sie nicht. Wenn du nicht darin sein möchtest oder
          deine Daten später gelöscht haben willst, sag es mir. Ich lösche sie dann.
        </li>
      </List>

      <H>Deine Rechte</H>
      <p className="mt-2">
        Du kannst jederzeit Auskunft verlangen, welche Daten ich von dir habe, und sie berichtigen oder löschen lassen. Deine
        Einwilligung zum Profilfoto oder zum Fotoversand kannst du jederzeit zurückziehen. Melde dich einfach bei mir, persönlich
        am Apéro oder unter{" "}
        <a href={`mailto:${MAIL}`} className="underline">
          {MAIL}
        </a>
        .
      </p>
    </div>
  );
}
