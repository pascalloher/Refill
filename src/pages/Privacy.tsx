import { Link } from 'react-router-dom';

export default function Privacy() {
  return (
    <div className="app">
      <main className="app-content">
        <h1>Datenschutz</h1>
        <p className="muted">Stand: 22. Dezember 2026</p>

        <section className="card stack">
          <h2>Wer verantwortlich ist</h2>
          <p>Verantwortlich für deine Daten ist der Verein, der dich als Mitglied erfasst hat. Wende dich bei Fragen an den Kassier. Den Kontakt findest du nach der Anmeldung unter «Konto».</p>
        </section>

        <section className="card stack">
          <h2>Welche Daten und wozu</h2>
          <ul>
            <li><b>Name, E-Mail, Telefon (freiwillig), Rolle und Zahlungsreferenz:</b> um dich zu erkennen, Zahlungen zuzuordnen und dich zu erreichen.</li>
            <li><b>Bezüge und Zahlungen mit Zeitpunkt, Produkt, Ort und Betrag:</b> um abzurechnen und das Inventar zu führen.</li>
            <li><b>Mitgliederbeitrag und Befreiung:</b> nur wenn dein Verein Beiträge mit Refill verwaltet.</li>
            <li><b>Einkaufsbelege:</b> für die Vereinsrechnung. Darauf kann stehen, wer eingekauft hat.</li>
            <li><b>Anmeldung:</b> E-Mail, Passwort (nur verschlüsselt als Prüfwert), IP-Adresse und Browserkennung, um dein Konto zu schützen.</li>
          </ul>
          <p>Es gibt keine Werbung, keine Statistikdienste und keine Weitergabe an Dritte zu eigenen Zwecken.</p>
        </section>

        <section className="card stack">
          <h2>Wer was sieht</h2>
          <ul>
            <li><b>Du:</b> deine eigenen Angaben und Buchungen.</li>
            <li><b>Helfer:</b> die Namen der Mitglieder, um für sie zu erfassen.</li>
            <li><b>Kassier und Revisor deines Vereins:</b> alle Angaben und Buchungen des Vereins.</li>
            <li><b>Betreiber der App:</b> technisch Zugriff auf alle Vereine, für Betrieb und Unterstützung.</li>
          </ul>
        </section>

        <section className="card stack">
          <h2>Wo die Daten liegen</h2>
          <p>Refill läuft bei Google (Firebase) als Auftragsbearbeiter. Vereinsdaten und Belege liegen in Zürich. Die Anmeldung mit E-Mail und Passwort bearbeitet Google in den USA. Beim Laden der App erfasst Google deine IP-Adresse.</p>
          <p>Auf deinem Gerät speichert die App deine Daten, damit sie auch ohne Empfang funktioniert. Beim Abmelden werden sie gelöscht, sofern alle Buchungen übertragen sind. Es gibt keine Cookies zur Nachverfolgung.</p>
        </section>

        <section className="card stack">
          <h2>Wie lange</h2>
          <p>Der Verein bewahrt Buchungen und Belege so lange auf, wie er sie für seine Rechnung braucht, in der Regel 10 Jahre. Sicherungskopien werden nach 14 Tagen gelöscht. Nach dem Löschen deines Kontos entfernt Google die Anmeldedaten innert 180 Tagen auch aus seinen Sicherungen.</p>
        </section>

        <section className="card stack">
          <h2>Deine Rechte</h2>
          <p>Du kannst Auskunft über deine Daten verlangen, sie berichtigen oder löschen lassen. Dein Konto löschst du selbst unter «Konto». Name und Buchungen bleiben danach für die Abrechnung beim Verein. Bist du nicht einverstanden, kannst du dich an den Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB) wenden.</p>
        </section>

        <Link className="btn full" to="/">Zurück</Link>
      </main>
    </div>
  );
}
