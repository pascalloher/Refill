# Refill – Hinweise für Claude

## Sprache
- Code immer auf Englisch: Bezeichner, Funktionen, Variablen, Typen, Firestore-Collections und -Felder, Storage-Pfade, Routen.
- Alle Dateien und Ordner mit englischen Namen.
- Kommentare nur sehr spärlich oder gar keine. Wenn doch, dann auf Deutsch.
- Benutzeroberfläche vorerst auf Deutsch (Schweizer Schreibweise, «ss» statt «ß»). Texte stehen direkt in den Komponenten.
- README und Commit-Nachrichten auf Deutsch.

## Projekt
- React 18, TypeScript, Vite, PWA; Firebase Auth (E-Mail/Passwort, bestätigte E-Mail Pflicht), Firestore mit Offline-Cache, Storage, Hosting.
- Mehrere Vereine: alle Daten unter `clubs/{clubId}`; Rollen in `clubs/{clubId}/access/{email}`; Betreiber in `operators/{uid}`. Datenmodell siehe README.
- Beträge sind ganze Rappen (`number`, Integer). Anzeige mit `chf()`, Eingabe mit `toRappen()` aus `src/lib/format.ts`.
- Buchungen (`transactions`, `stockMovements`, `cashBook`) sind unveränderlich. Korrekturen nur als Gegenbuchung; Storno hat die ID `reversal_<id>`.
- Saldo, Bestand und Kassenbestand werden immer aus den Buchungen berechnet (`src/lib/calc.ts`), nie gespeichert.
- Der App wird nie vertraut: jede neue Schreiboperation braucht eine passende Regel in `firestore.rules` bzw. `storage.rules` und Tests in `tests/firestore.rules.test.ts`.

## Prüfen
- `npm run typecheck` und `npm run build`
- `npm run test:rules` (Firestore-Emulator, braucht Java 25). Läuft auch in GitHub Actions.

## Repository
- Das Repository verwendet das Objektformat SHA-256. `actions/checkout` funktioniert damit nicht; die CI checkt manuell mit `git init --object-format=sha256` aus.
- Deployment (`npm run deploy`) macht Pascal selbst oder die CI mit seinem Service-Account-Secret.
