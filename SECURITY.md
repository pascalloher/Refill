# Sicherheit

## Schwachstellen melden

Bitte melde Sicherheitslücken **nicht** in einem öffentlichen Issue, sondern vertraulich über
GitHub: *Security → Report a vulnerability* (Private Vulnerability Reporting) in diesem Repository.

Hilfreich sind: betroffene Funktion oder Datei, Schritte zum Nachstellen, mögliche Auswirkung.
Wir bestätigen den Eingang innert 7 Tagen und informieren über das weitere Vorgehen.
Bitte keine Tests gegen die produktive Instanz mit fremden Konten oder Daten.

## Unterstützte Versionen

Unterstützt wird nur die aktuell veröffentlichte Version. Die laufende Version steht in der App
unter «Konto» und in der Verwaltung (Version, Commit und Buildzeitpunkt).

## Massnahmen

- Alle Zugriffe werden serverseitig durch die Firebase-Sicherheitsregeln geprüft und getestet (`npm run test:rules`).
- Datensparsamkeit: keine Analytics, kein Tracking, keine Skripte von Dritten; Vereinsdaten in `europe-west6` (Zürich), Anmeldung über Firebase Authentication (USA).
- Strenge Content-Security-Policy und Security-Header im Hosting (`firebase.json`).
- Abhängigkeiten werden durch Dependabot aktualisiert, `npm audit` läuft in jeder CI; GitHub Actions sind auf Commit-SHAs gepinnt.
- Zu jedem Build wird eine SBOM im CycloneDX-Format erzeugt (CI-Artefakt `sbom`).
