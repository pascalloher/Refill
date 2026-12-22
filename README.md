# Refill

Getränkeliste für Vereine: Mitglieder erfassen ihre Getränke selbst auf dem Smartphone, der Kassier führt Zahlungen, Einkäufe, Inventar und Kasse in der Verwaltung.

- **App für Mitglieder:** Anmeldung mit E-Mail und Passwort, Getränk mit einem Tippen erfassen (auch ohne Empfang), Rückgängig innert 10 Minuten, Konto mit Verlauf und laufendem Saldo, Helfertage.
- **Verwaltung:** Übersicht, Mitglieder mit Saldo-Import aus Excel, Zahlungen, Kassabuch mit Kassensturz, Einkäufe mit Belegfoto, Inventar je Lagerort, Depot und Leergut beim Händler, Produkte und Preise, Helfertage, Berichte und Excel-Export, Vereinsprofil mit Logo und Farbe, Lager- und Bezugsorte mit QR-Schildern.
- **Mehrere Vereine:** Alle Daten liegen unter `clubs/{clubId}`. Die Sicherheitsregeln trennen die Vereine.

Technik: React, TypeScript, Vite, installierbare Web-App (PWA), Firebase Authentication, Firestore (offline-fähig), Storage, Hosting.

## Eigene Instanz einrichten

Refill läuft in deinem eigenen Firebase-Projekt. In dieser Anleitung steht `<projekt>` für dessen Projekt-ID.

### 1. Repository kopieren und Projekt eintragen

Das Repository forken. Darin steht noch die Konfiguration der ursprünglichen Instanz. Ersetze sie vollständig, bevor du die App
startest oder veröffentlichst:

| Datei | Anpassen |
|---|---|
| `.env.example` | alle `VITE_FIREBASE_…`-Werte aus der Firebase-Konsole |
| `.github/workflows/ci.yml` | dieselben Werte im Block `env` und beide Angaben `--project` |
| `.firebaserc` | Projekt-ID und Name des Storage-Buckets |
| `scripts/setup-cd.sh` | `PROJECT`, `REPO`, `REPO_ID`, `OWNER_ID` |
| `scripts/setup-backup.sh` | `PROJECT` |
| `src/pages/Privacy.tsx` | Datenschutzerklärung prüfen: Standort, Aufbewahrung, Zuständigkeit |

`REPO_ID` und `OWNER_ID` liefert `gh api repos/<konto>/<repo> --jq '.id, .owner.id'`.

### 2. Firebase-Projekt (einmalig, in der Konsole)

1. **Blaze-Plan** aktivieren (wegen Storage) und ein Budget mit Warnung setzen.
2. **Firestore** erstellen, Produktionsmodus. Der Standort lässt sich später nicht ändern, für die Schweiz `europe-west6` (Zürich).
3. **Authentication → Anmeldemethode → E-Mail/Passwort** aktivieren, Passwortrichtlinie auf mindestens 12 Zeichen setzen.
   Unter *Vorlagen* die Sprache der E-Mails auf Deutsch stellen.
4. **Storage** aktivieren (gleicher Standort).
5. **Web-App registrieren** (Projekteinstellungen → Deine Apps) und die Werte gemäss Schritt 1 eintragen. Sie sind nicht geheim,
   geschützt wird durch die Sicherheitsregeln.
6. **API-Schlüssel beschränken:** Google Cloud Console → APIs & Dienste → Anmeldedaten → «Browser key (auto created by Firebase)»:
   - *Anwendungseinschränkungen* → Websites: `https://<projekt>.web.app/*`, `https://<projekt>.firebaseapp.com/*`,
     `https://<projekt>--*.web.app/*` (Vorschauen), `http://localhost:5173/*` (lokal), allenfalls die eigene Domain.
   - *API-Einschränkungen* → nur: Identity Toolkit API, Token Service API, Cloud Firestore API,
     Cloud Storage for Firebase API, Firebase Installations API.
7. **Authentication → Einstellungen → Autorisierte Domains:** die eigene Domain ergänzen, falls du eine verwendest.

### 3. Veröffentlichen

Empfohlen ist der automatische Weg über GitHub Actions, siehe [Release-Prozess](#release-prozess-cicd). Von Hand geht es so:

```bash
npm install
cp .env.example .env
npx firebase login
npm run deploy          # baut die App und lädt Hosting, Firestore-Regeln, Indizes und Storage-Regeln hoch
```

Beim ersten Hochladen der Storage-Regeln fragt Firebase, ob Storage auf Firestore zugreifen darf. Mit «Ja» bestätigen, sonst funktionieren Belege und Logo nicht.

Die App ist danach unter `https://<projekt>.web.app` erreichbar.

### 4. Ersten Verein anlegen

1. In der App ein Konto erstellen und die E-Mail bestätigen.
2. In der Firebase-Konsole unter **Authentication → Users** die **UID** dieses Kontos kopieren.
3. In **Firestore** eine Sammlung `operators` anlegen und darin ein Dokument mit genau dieser UID als ID (ein beliebiges Feld, z. B. `name`).
4. App neu laden → «Vereine verwalten (Betreiber)» → Verein anlegen. Dabei wird der erste Kassier, ein Lagerort und ein Bezugsort erstellt.
5. In der Verwaltung: Einstellungen (Logo, Farbe, TWINT, Kontakt, Orte), Produkte, Mitglieder (oder Salden importieren), Anfangsbestand im Inventar, Anfangsbestand im Kassabuch.

### 5. Mitglieder einladen

Der Kassier erfasst das Mitglied mit seiner E-Mail-Adresse. Das Mitglied erstellt dann in der App ein Konto mit genau dieser Adresse und bestätigt sie. Mitglieder ohne E-Mail werden ohne Login geführt; Helfer oder Kassier erfassen für sie.

## Lokal entwickeln

Am einfachsten gegen die Emulatoren, ganz ohne Firebase-Projekt (braucht Java 25). In `.env`:

```
VITE_USE_EMULATOR=true
VITE_FIREBASE_API_KEY=demo-key
VITE_FIREBASE_PROJECT_ID=demo-refill
VITE_FIREBASE_AUTH_DOMAIN=demo-refill.firebaseapp.com
VITE_FIREBASE_STORAGE_BUCKET=demo-refill.appspot.com
VITE_FIREBASE_APP_ID=1:1:web:1
```

```bash
npm install
npm run emulator        # in einem Terminal
npm run dev             # in einem zweiten
```

| Befehl | Prüft |
|---|---|
| `npm run typecheck` | Typen |
| `npm run test:unit` | Berechnungen und Excel-Import, ohne Emulator |
| `npm run test:rules` | Sicherheitsregeln und alle Schreibfunktionen der App gegen den Emulator |
| `npm run test:e2e` | die gebaute App im Browser (einmalig `npx playwright install chromium`) |

## Sicherheit

Der App wird nie vertraut. `firestore.rules` prüft jede Buchung auf dem Server:

- Menge ganzzahlig 1–20, Preis gleich dem Produktpreis, Betrag = Preis × Menge (am Helfertag 0, nur während des Helfertags)
- Buchung nur für sich selbst (Helfer und Kassier auch für andere)
- Serverzeit, keine erfundenen Daten; Buchungen können weder geändert noch gelöscht werden
- Storno nur für die eigene Erfassung, nur innert 10 Minuten, nur einmal
- Zahlungen, Preise, Rollen, Lager und Kasse nur durch den Kassier; der Revisor liest nur
- Kein Zugriff auf andere Vereine

Die Tests in `tests/firestore.rules.test.ts` versuchen genau diese Angriffe, die Regeln müssen sie alle abweisen. GitHub Actions
führt alle Prüfungen bei jedem Pull Request aus (`.github/workflows/ci.yml`).

Sicherheitslücken bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

### Updates und Version

Refill ist eine PWA: Die App liegt nach dem ersten Besuch im Cache des Geräts und startet auch ohne Empfang.
Nach einem Deployment holt sich der Service Worker die neue Version beim nächsten Öffnen, beim Zurückkehren
in die App und spätestens alle 30 Minuten. Aktiviert wird sie beim Start oder im Leerlauf, nie während einer
Eingabe. In der Verwaltung erscheint stattdessen der Hinweis «Neuere Version». Erfasste, aber noch nicht übertragene
Buchungen bleiben dabei erhalten (Firestore-Offline-Speicher).

Die laufende Version steht unter «Konto», auf der Anmeldeseite und in der Verwaltung: Versionsnummer, Commit
und Buildzeitpunkt. Ist auf dem Server schon eine neuere Version (`/version.json`), erscheint der Hinweis
«Neuere Version» mit «Jetzt laden».

Regeländerungen gelten sofort für alle, auch für Geräte, die noch die alte App im Cache haben.
Änderungen am Datenmodell deshalb so gestalten, dass die vorherige App-Version noch funktioniert.

## Release-Prozess (CI/CD)

Jede Änderung läuft über einen Pull Request. Der Merge auf `main` ist die einzige Freigabe, danach geht alles automatisch.

| Ereignis | Ablauf |
|---|---|
| Pull Request | Schwachstellen, Typen, Regeltests, Build, Browser-Tests → Vorschau auf `<projekt>--pr-<nr>-….web.app` (7 Tage), Link als Kommentar im PR |
| Merge auf `main` | erneut prüfen → Version `JJJJ.MM.TT-n` → Regeln, Indizes und App veröffentlichen → GitHub-Release mit Änderungen und SBOM |

GitHub meldet sich bei Google über Workload Identity Federation an: kein gespeicherter Schlüssel. Das Deployment-Konto
darf nur in der GitHub-Umgebung `production` (nur `main`) verwendet werden, das Vorschau-Konto nur in `preview`.
Keines der beiden kann Daten lesen.

### Einmalig einrichten

1. **Workload Identity:** In der [Google Cloud Shell](https://shell.cloud.google.com) das Repository holen und
   `bash scripts/setup-cd.sh` ausführen. Das Skript gibt drei Werte aus.
2. **GitHub → Settings → Environments:**
   - `production` anlegen, *Deployment branches and tags* → *Selected branches* → nur `main`.
   - `preview` anlegen (ohne Einschränkung).
3. **GitHub → Settings → Secrets and variables → Actions → Variables:**
   `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `GCP_PREVIEW_SA` (aus Schritt 1).
4. **GitHub → Settings → Rules → Rulesets → New branch ruleset** für `main`, *Enforcement: Active*:
   *Restrict deletions*, *Block force pushes*, *Require a pull request before merging*, *Require linear history*,
   *Require status checks to pass* → `check` und `e2e`. Eine Freigabe (Approval) nur verlangen, wenn mehrere Personen
   mitarbeiten, denn eigene Pull Requests kann man nicht selbst freigeben.

Solange die Variablen fehlen, wird nur geprüft und nichts veröffentlicht.

### Testverein für Vorschauen

Vorschauen laufen gegen die echte Datenbank. Die Sicherheitsregeln trennen die Vereine, deshalb wird in einem eigenen
Testverein (z. B. `test`) mit erfundenen Daten getestet:

- Testkonten mit eigener E-Mail-Adresse (z. B. `name+test@…`), die **nur** im Testverein Zugang haben.
- In einer Vorschau nie mit dem Betreiber- oder einem echten Kassier-Konto anmelden. Die Vorschau ist eine eigene
  Adresse mit eigener Anmeldung; die gelbe Leiste oben zeigt, dass es eine Vorschau ist.
- Änderungen an den Sicherheitsregeln lassen sich in Vorschauen nicht testen (die Regeln gelten projektweit).
  Sie werden in der CI mit dem Emulator getestet und erst mit dem Merge veröffentlicht.

## Backups

`bash scripts/setup-backup.sh` einmalig in der Google Cloud Shell ausführen: tägliches Backup von Firestore mit 14 Tagen
Aufbewahrung und Löschschutz für die Datenbank. Belege und Logos liegen in Storage und sind darin nicht enthalten; die App
kann sie nicht löschen oder überschreiben.

Wiederherstellen geht immer in eine **neue** Datenbank, die laufende bleibt unverändert:

```
gcloud firestore backups list --location=<standort>
gcloud firestore databases restore --source-backup=<Name aus der Liste> --destination-database=restore-test
```

Einmal im Jahr testen und die Testdatenbank danach wieder löschen.

## Datenmodell

```
operators/{uid}
clubs/{clubId}                     name, shortName, color, logoPath, twint, debtLimit, membershipFees, contact
  access/{email}                   email, memberId, role (member|helper|treasurer|auditor)   – wer sich anmelden darf
  members/{id}                     lastName, firstName, email, phone, role, active, reference, feeExempt
  directory/{memberId}             lastName, firstName, active   – für Helfer, ohne Kontaktdaten
  products/{id}                    name, category, price (Rappen), color, active, sortOrder, unit, minStock{storageLocationId: n}, bottleDeposit, crateSize, crateDeposit
  storageLocations/{id}            name, active
  pickupLocations/{id}             name, active, storageLocationId
  helperDays/{id}                  occasion, start, end, message
  transactions/{id}                type (consumption|reversal|payment|carryover|adjustment), memberId, amount (Rappen, > 0 = offen) …
  stockMovements/{id}              type (purchase|adjustment|transfer|stocktake|opening), productId, storageLocationId, quantity
  depositMovements/{id}            type (purchase|return|adjustment), productId, bottles, crates, amount (> 0 = beim Händler hinterlegt)
  purchases/{id}                   date, supplier, total, paymentMethod (clubCard|cash|private), items[], receiptPath, status (draft|posted)
  cashBook/{id}                    date, note, amount, type (income|expense|withdrawal|deposit|difference|opening)
```

Storage: `clubs/{clubId}/logo/…` (Logo, max. 2 MB) und `clubs/{clubId}/receipts/…` (Belege, max. 10 MB).

Alle Beträge sind ganze Rappen. Saldo, Bestand und Kassenbestand werden aus den Buchungen berechnet.

## Noch nicht enthalten

Kontoauszug-Import mit automatischer Zuordnung, Jahresbeiträge als eigene Forderung mit Erinnerung, Nachschub-Benachrichtigung
per E-Mail oder Push, Jahresabschluss mit Sperre.
