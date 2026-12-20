# Refill

Getränkeliste für Vereine: Mitglieder erfassen ihre Getränke selbst auf dem Smartphone, der Kassier führt Zahlungen, Einkäufe, Inventar und Kasse in der Verwaltung.

- **App für Mitglieder:** Anmeldung mit E-Mail und Passwort, Getränk mit einem Tippen erfassen (auch ohne Empfang), Rückgängig innert 10 Minuten, Konto mit Verlauf und laufendem Saldo, Helfertage.
- **Verwaltung:** Übersicht, Mitglieder mit Saldo-Import aus Excel, Zahlungen, Kassabuch mit Kassensturz, Einkäufe mit Belegfoto, Inventar je Lagerort, Produkte und Preise, Helfertage, Berichte und Excel-Export, Vereinsprofil mit Logo und Farbe, Lager- und Bezugsorte mit QR-Schildern.
- **Mehrere Vereine:** Alle Daten liegen unter `clubs/{clubId}`. Die Sicherheitsregeln trennen die Vereine.

Technik: React, TypeScript, Vite, installierbare Web-App (PWA), Firebase Authentication, Firestore (offline-fähig), Storage, Hosting.

## Einrichtung

### 1. Firebase-Projekt (einmalig, in der Konsole)

Projekt `refill-bc364`:

1. **Blaze-Plan** aktivieren (wegen Storage) und ein Budget mit Warnung setzen.
2. **Firestore** erstellen, Standort `europe-west6` (Zürich), Produktionsmodus.
3. **Authentication → Anmeldemethode → E-Mail/Passwort** aktivieren. Unter *Vorlagen* die Sprache der E-Mails auf Deutsch stellen.
4. **Storage** aktivieren (gleicher Standort).
5. **Web-App registrieren** (Projekteinstellungen → Deine Apps) und die Werte in `.env` eintragen (siehe `.env.example`).
6. **Authentication → Einstellungen → Autorisierte Domains:** die spätere eigene Domain ergänzen, falls ihr eine verwendet.

### 2. Lokal starten

```bash
npm install
cp .env.example .env    # Werte aus der Firebase-Konsole eintragen
npm run dev
```

### 3. Veröffentlichen

```bash
npm install -g firebase-tools
firebase login
npm run deploy          # baut die App und lädt Hosting, Firestore-Regeln, Indizes und Storage-Regeln hoch
```

Beim ersten Hochladen der Storage-Regeln fragt Firebase, ob Storage auf Firestore zugreifen darf. Mit «Ja» bestätigen, sonst funktionieren Belege und Logo nicht.

Die App ist danach unter `https://refill-bc364.web.app` erreichbar.

### 4. Ersten Verein anlegen

1. In der App ein Konto erstellen und die E-Mail bestätigen.
2. In der Firebase-Konsole unter **Authentication → Users** die **UID** dieses Kontos kopieren.
3. In **Firestore** eine Sammlung `operators` anlegen und darin ein Dokument mit genau dieser UID als ID (ein beliebiges Feld, z. B. `name: "Pascal"`).
4. App neu laden → «Vereine verwalten (Betreiber)» → Verein anlegen. Dabei wird der erste Kassier, ein Lagerort und ein Bezugsort erstellt.
5. In der Verwaltung: Einstellungen (Logo, Farbe, TWINT, Orte), Produkte, Mitglieder (oder Salden importieren), Anfangsbestand im Inventar, Anfangsbestand im Kassabuch.

### Mitglieder einladen

Der Kassier erfasst das Mitglied mit seiner E-Mail-Adresse. Das Mitglied erstellt dann in der App ein Konto mit genau dieser Adresse und bestätigt sie. Mitglieder ohne E-Mail werden ohne Login geführt; Helfer oder Kassier erfassen für sie.

## Sicherheit

Der App wird nie vertraut. `firestore.rules` prüft jede Buchung auf dem Server:

- Menge ganzzahlig 1–20, Preis gleich dem Produktpreis, Betrag = Preis × Menge (am Helfertag 0, nur während des Helfertags)
- Buchung nur für sich selbst (Helfer und Kassier auch für andere)
- Serverzeit, keine erfundenen Daten; Buchungen können weder geändert noch gelöscht werden
- Storno nur für die eigene Erfassung, nur innert 10 Minuten, nur einmal
- Zahlungen, Preise, Rollen, Lager und Kasse nur durch den Kassier; der Revisor liest nur
- Kein Zugriff auf andere Vereine

Die Tests in `tests/firestore.rules.test.ts` versuchen genau diese Angriffe und müssen alle scheitern:

```bash
npm run test:rules      # braucht Java (für den Firestore-Emulator)
```

GitHub Actions führt Typprüfung, Regeltests und Build bei jedem Push aus (`.github/workflows/ci.yml`).

### Automatisch veröffentlichen (optional)

1. In der Google Cloud Console ein Dienstkonto mit den Rollen *Firebase Admin* anlegen und einen JSON-Schlüssel erstellen.
2. In GitHub unter *Settings → Secrets and variables → Actions*:
   - Secret `FIREBASE_SERVICE_ACCOUNT` = Inhalt der JSON-Datei
   - Variables `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
3. Jeder Push auf `main` wird dann geprüft und veröffentlicht.

## Datenmodell

```
operators/{uid}
clubs/{clubId}                     name, shortName, color, logoPath, twint, debtLimit
  access/{email}                   email, memberId, role (member|helper|treasurer|auditor)   – wer sich anmelden darf
  members/{id}                     lastName, firstName, email, phone, role, active, reference, feeExempt
  products/{id}                    name, category, price (Rappen), color, active, sortOrder, unit, minStock{storageLocationId: n}
  storageLocations/{id}            name, active
  pickupLocations/{id}             name, active, storageLocationId
  helperDays/{id}                  occasion, start, end, message
  transactions/{id}                type (consumption|reversal|payment|carryover|adjustment), memberId, amount (Rappen, > 0 = offen) …
  stockMovements/{id}              type (purchase|adjustment|transfer|stocktake|opening), productId, storageLocationId, quantity
  purchases/{id}                   date, supplier, total, paymentMethod (clubCard|cash|private), items[], receiptPath, status (draft|posted)
  cashBook/{id}                    date, note, amount, type (income|expense|withdrawal|deposit|difference|opening)
```

Storage: `clubs/{clubId}/logo/…` (Logo, max. 2 MB) und `clubs/{clubId}/receipts/…` (Belege, max. 10 MB).

Alle Beträge sind ganze Rappen. Saldo, Bestand und Kassenbestand werden aus den Buchungen berechnet.

## Noch nicht enthalten

Kontoauszug-Import mit automatischer Zuordnung, Mitgliederbeiträge, Nachschub-Benachrichtigung per E-Mail/Push, Jahresabschluss mit Sperre, Schnittstelle für Claude, Einrichtungsassistent für weitere Vereine (siehe Anforderungsdokument, Etappen 2 und 3).
